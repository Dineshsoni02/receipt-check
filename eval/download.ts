/**
 * Downloads the validation and test parts of CORD v2 (photos and labels) from Hugging Face into
 * eval/cord. Files that are already there are skipped, so an interrupted run can be repeated.
 */
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { type CordRow, labelsFile, photoFile, type Split, SPLITS } from "./cord";
import type { CordLabel } from "./truth";

const ROWS_PER_PART = 100;
const ROWS_URL =
  "https://datasets-server.huggingface.co/rows?dataset=naver-clova-ix/cord-v2&config=default";

interface Page {
  rows: { row_idx: number; row: { image: { src: string }; ground_truth: string } }[];
}

async function get(url: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (response.ok || response.status === 422) return response;
      throw new Error(`HTTP ${response.status}`);
    } catch (error) {
      if (attempt === 5) throw error;
      await sleep(attempt * 2000);
    }
  }
}

/** The server refuses pages that make it read too much, so the page shrinks until it fits. */
async function pageAt(split: Split, offset: number): Promise<Page> {
  for (let length = 50; length >= 1; length = Math.floor(length / 2)) {
    const response = await get(`${ROWS_URL}&split=${split}&offset=${offset}&length=${length}`);
    if (response.ok) return (await response.json()) as Page;
  }
  throw new Error(`Hugging Face refuses the rows from ${offset} of "${split}".`);
}

async function download(split: Split): Promise<void> {
  const done: CordRow[] = [];
  while (done.length < ROWS_PER_PART) {
    const { rows } = await pageAt(split, done.length);
    for (const { row_idx, row } of rows) {
      const id = `${split}-${String(row_idx).padStart(3, "0")}`;
      const { gt_parse } = JSON.parse(row.ground_truth) as { gt_parse: CordLabel };
      done.push({ id, label: gt_parse });
      if (existsSync(photoFile(id))) continue;
      const photo = await get(row.image.src);
      if (!photo.ok) throw new Error(`The photo of ${id} is missing (HTTP ${photo.status}).`);
      await writeFile(photoFile(id), Buffer.from(await photo.arrayBuffer()));
    }
    console.log(`${split}: ${done.length} of ${ROWS_PER_PART}`);
  }
  await writeFile(labelsFile(split), JSON.stringify(done, null, 1));
}

await mkdir(new URL(".", labelsFile("test")), { recursive: true });
for (const split of SPLITS) {
  if (existsSync(labelsFile(split))) console.log(`${split}: already here`);
  else await download(split);
}
