import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { PrintedReceipt } from "@/core/receipt";
import { type CordLabel, truthOf } from "./truth";

/** The rules are tuned on "validation". "test" is only for the final score. */
export const SPLITS = ["validation", "test"] as const;
export type Split = (typeof SPLITS)[number];

/** A row of CORD v2 as the download keeps it. */
export interface CordRow {
  /** The split and the row in the data set, such as "test-007". */
  id: string;
  label: CordLabel;
}

export interface TrueReceipt {
  id: string;
  truth: PrintedReceipt;
}

interface LabelFix {
  why: string;
  fix: Partial<PrintedReceipt>;
}

const FOLDER = new URL("./cord/", import.meta.url);

export function labelsFile(split: Split): URL {
  return new URL(`${split}.json`, FOLDER);
}

export function photoFile(id: string): URL {
  return new URL(`${id}.jpg`, FOLDER);
}

export async function loadReceipts(split: Split): Promise<TrueReceipt[]> {
  if (!existsSync(labelsFile(split))) {
    throw new Error('The receipts aren\'t here yet. Run "npm run eval:download" first.');
  }
  const rows = await readJson<CordRow[]>(labelsFile(split));
  const fixes = await readJson<Record<string, LabelFix>>(
    new URL("./label-fixes.json", import.meta.url),
  );
  return rows.map(({ id, label }) => ({ id, truth: { ...truthOf(label), ...fixes[id]?.fix } }));
}

export function splitFrom(argument: string | undefined): Split {
  const split = SPLITS.find((name) => name === argument);
  if (!split) throw new Error(`Say which part to use: ${SPLITS.join(" or ")}.`);
  return split;
}

async function readJson<T>(file: URL): Promise<T> {
  return JSON.parse(await readFile(file, "utf8")) as T;
}
