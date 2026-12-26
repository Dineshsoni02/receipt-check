/**
 * Copies a few receipts of the validation part with their saved readings into samples/, so that the
 * app can be tried without a key. Usage: npm run eval:samples
 */
import { copyFile, readFile, writeFile } from "node:fs/promises";
import type { Samples } from "@/server/samples";
import { photoFile } from "./cord";
import { type OcrLine, readWithRules } from "./rules";

/** Chosen by hand: some that add up, and one of each typical problem. */
const IDS = ["000", "007", "014", "021", "023", "025", "077", "094"].map(
  (number) => `validation-${number}`,
);

const FOLDER = new URL("../samples/", import.meta.url);

const saved = await readFile(new URL("./saved/ocr-validation.json", import.meta.url), "utf8");
const texts = JSON.parse(saved) as Record<string, OcrLine[]>;

const samples: Samples = {
  readBy: "Their readings are saved results of local text recognition and rules, not of a model.",
  receipts: IDS.map((id) => ({ photo: `${id}.jpg`, readings: [readWithRules(texts[id] ?? [])] })),
};
for (const id of IDS) await copyFile(photoFile(id), new URL(`${id}.jpg`, FOLDER));
await writeFile(new URL("samples.json", FOLDER), `${JSON.stringify(samples, null, 2)}\n`);
