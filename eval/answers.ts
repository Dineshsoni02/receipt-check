import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { appendFile, readFile, writeFile } from "node:fs/promises";
import type { PrintedReceipt } from "@/core/receipt";
import type { Message, Tokens } from "@/reader/chat";
import { INSTRUCTIONS } from "@/reader/instructions";
import { ANSWER_FORMAT } from "@/reader/schema";

/** An answer of a model as it is kept in eval/saved/answers.jsonl. */
export interface SavedAnswer {
  key: string;
  model: string;
  receipt: string;
  look: number;
  askedAt: string;
  /** Between the request and its answer, without waiting for a turn or further tries. */
  seconds: number;
  tokens: Tokens | null;
  answer: PrintedReceipt;
}

const ANSWERS = new URL("./saved/answers.jsonl", import.meta.url);
const REQUESTS = new URL("./saved/requests.json", import.meta.url);

export async function savedAnswers(): Promise<Map<string, SavedAnswer>> {
  const text = existsSync(ANSWERS) ? await readFile(ANSWERS, "utf8") : "";
  const answers = text
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as SavedAnswer);
  return new Map(answers.map((answer) => [answer.key, answer]));
}

export async function saveAnswer(answer: SavedAnswer): Promise<void> {
  await appendFile(ANSWERS, `${JSON.stringify(answer)}\n`);
}

/** The same question about the same photo to the same model has the same key. */
export function keyOf(model: string, messages: Message[]): string {
  return createHash("sha256")
    .update(JSON.stringify({ model, messages, format: ANSWER_FORMAT }))
    .digest("hex")
    .slice(0, 16);
}

/** Changes with the instructions, so that a report can say which ones it belongs to. */
export function instructionsId(): string {
  return createHash("sha256")
    .update(INSTRUCTIONS + JSON.stringify(ANSWER_FORMAT))
    .digest("hex")
    .slice(0, 8);
}

/** Counts every request that was ever sent, also those without an answer. */
export async function countRequest(model: string): Promise<void> {
  const counts = await requestCounts();
  counts[model] = (counts[model] ?? 0) + 1;
  await writeFile(REQUESTS, `${JSON.stringify(counts, null, 2)}\n`);
}

export async function requestCounts(): Promise<Record<string, number>> {
  if (!existsSync(REQUESTS)) return {};
  return JSON.parse(await readFile(REQUESTS, "utf8")) as Record<string, number>;
}
