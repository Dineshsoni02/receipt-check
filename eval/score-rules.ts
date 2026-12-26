/**
 * Scores local text recognition plus rules, the reader without a language model.
 * Usage: npm run eval:rules -- <validation|test>
 */
import { readFile } from "node:fs/promises";
import { loadReceipts, splitFrom } from "./cord";
import { saveReport } from "./report";
import { type OcrLine, readWithRules } from "./rules";
import { details, mainScores, scoreAll } from "./score";

const split = splitFrom(process.argv[2]);
const saved = await readFile(new URL(`./saved/ocr-${split}.json`, import.meta.url), "utf8");
const texts = JSON.parse(saved) as Record<string, OcrLine[]>;
const readings = Object.fromEntries(
  Object.entries(texts).map(([id, lines]) => [id, readWithRules(lines)]),
);
const all = scoreAll(await loadReceipts(split), readings);

await saveReport(`rules-${split}`, [
  `# PaddleOCR and rules, ${split} part`,
  "",
  `Made by \`npm run eval:rules -- ${split}\` from the recognised text in \`eval/saved/ocr-${split}.json\`.`,
  "",
  ...mainScores(all),
  "",
  ...details(all),
]);
