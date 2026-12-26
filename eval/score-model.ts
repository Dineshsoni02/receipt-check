/**
 * Lets the model read the receipts and scores it. Every answer is saved, and a saved question isn't
 * asked again. Without --requests nothing is sent, and only saved answers are used. With --only, the
 * score of a few receipts is printed, but not saved as a report.
 *
 * Usage: npm run eval:model -- <validation|test> [--requests 120] [--only 003,017]
 */
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import type { PrintedReceipt } from "@/core/receipt";
import { askModel, type Message, ModelError, pace, type Tokens } from "@/reader/chat";
import { chooseReading, type Readings, readReceipt } from "@/reader/read";
import { ANSWER_FORMAT, parseAnswer } from "@/reader/schema";
import { photoUrl, preparePhoto } from "@/server/photo";
import { modelName, readSettings } from "@/server/settings";
import {
  countRequest,
  instructionsId,
  keyOf,
  requestCounts,
  saveAnswer,
  type SavedAnswer,
  savedAnswers,
} from "./answers";
import { loadReceipts, photoFile, splitFrom } from "./cord";
import { saveReport, share } from "./report";
import { details, isRight, mainScores, scoreAll } from "./score";
import { CORD_CURRENCY } from "./truth";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    requests: { type: "string", default: "0" },
    only: { type: "string" },
  },
});
const split = splitFrom(positionals[0]);
const only = values.only?.split(",").map((number) => `${split}-${number}`);
const receipts = (await loadReceipts(split)).filter(({ id }) => !only || only.includes(id));

const { model, requestsPerMinute } = readSettings();
const name = modelName();
const saved = await savedAnswers();
const nextTurn = pace(requestsPerMinute);
let requestsLeft = Number(values.requests);
let sentAt = new Date();
const used: SavedAnswer[] = [];

class LimitReached extends Error {}

async function beforeRequest() {
  if (requestsLeft <= 0) throw new LimitReached("The limit for this run is reached.");
  requestsLeft--;
  await nextTurn();
  await countRequest(name);
  sentAt = new Date();
}

/** The photo is only loaded if there is a question about it. The saved key has its name instead. */
async function ask(id: string, messages: Message[]): Promise<PrintedReceipt> {
  const key = keyOf(name, messages);
  const known = saved.get(key);
  if (known) {
    used.push(known);
    return known.answer;
  }
  if (!model || requestsLeft <= 0) throw new LimitReached("This answer isn't saved.");

  const { jpeg } = await preparePhoto(await readFile(photoFile(id)));
  const url = photoUrl(jpeg);
  const withPhoto = JSON.parse(
    JSON.stringify(messages).replace(JSON.stringify(id), JSON.stringify(url)),
  ) as Message[];
  let tokens: Tokens | null = null;
  const answer = await askModel(model, withPhoto, ANSWER_FORMAT, parseAnswer, {
    beforeRequest,
    onTokens: (used) => (tokens = used),
  });
  const seconds = Math.round((Date.now() - sentAt.getTime()) / 100) / 10;
  const look = messages.length > 2 ? 2 : 1;
  const askedAt = sentAt.toISOString();
  const entry = { key, model: name, receipt: id, look, askedAt, seconds, tokens, answer };
  used.push(entry);
  await saveAnswer(entry);
  console.log(`${id}, look ${look}: ${seconds} s`);
  return answer;
}

const looks: Record<string, Readings> = {};
for (const { id } of receipts) {
  try {
    looks[id] = await readReceipt(id, CORD_CURRENCY, (messages) => ask(id, messages));
  } catch (error) {
    if (error instanceof LimitReached) continue;
    if (!(error instanceof ModelError)) throw error;
    console.log(`${id}: ${error.message}`);
    if (!error.isPassing) break;
  }
}

const unread = receipts.filter(({ id }) => !looks[id]);
if (unread.length > 0) {
  console.log(`Unfinished: ${unread.length} of ${receipts.length} receipts have no answer yet.`);
  process.exit(1);
}

function scoreWith(choose: (readings: Readings) => PrintedReceipt) {
  const chosen = Object.entries(looks).map(([id, readings]) => [id, choose(readings)] as const);
  return scoreAll(receipts, Object.fromEntries(chosen));
}

const first = scoreWith(([reading]) => reading);
const final = scoreWith((readings) => chooseReading(readings, CORD_CURRENCY).reading);
const again = final.filter(({ id }) => looks[id]?.[1]);
const solved = again.filter(({ verdict }) => verdict.ready);
const perReceipt = (amount: (answer: SavedAnswer) => number) =>
  used.reduce((sum, answer) => sum + amount(answer), 0) / receipts.length;
const tokensIn = Math.round(perReceipt(({ tokens }) => tokens?.input ?? 0));
const tokensOut = Math.round(perReceipt(({ tokens }) => tokens?.output ?? 0));
const days = used.map(({ askedAt }) => askedAt.slice(0, 10)).sort();

const report = [
  `# ${name}, ${split} part`,
  "",
  `Made by \`npm run eval:model -- ${split}\` from the answers in \`eval/saved/answers.jsonl\` (${[...new Set([days[0], days.at(-1)])].join(" to ")}, instructions ${instructionsId()}). All runs so far sent ${(await requestCounts())[name] ?? 0} requests to this model, tuning and further tries included.`,
  "",
  "## First look only",
  "",
  ...mainScores(first),
  "",
  "## With a second look where the numbers contradict each other",
  "",
  ...mainScores(final),
  "",
  `The model was asked again about ${again.length} receipts. After that ${solved.length} of them were ready, and of these were right: ${share(solved.filter(isRight).length, solved.length)}.`,
  "",
  `On average, a receipt took ${tokensIn} input tokens, ${tokensOut} output tokens and ${perReceipt(({ seconds }) => seconds).toFixed(1)} seconds, with its second look and without further tries.`,
  "",
  ...details(final),
];
if (only) console.log(report.join("\n"));
else await saveReport(`model-${split}`, report);
