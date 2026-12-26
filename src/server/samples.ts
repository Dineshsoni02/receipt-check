import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Currency } from "@/core/money";
import { chooseReading, type Readings } from "@/reader/read";
import { preparePhoto } from "./photo";
import type { Store } from "./store";

/** Receipts from CORD v2 with saved readings, so that the app can be tried without a key. */
export interface Samples {
  /** Who read the photos, and when. */
  readBy: string;
  receipts: { photo: string; readings: Readings }[];
}

const FOLDER = join(process.cwd(), "samples");

export async function loadSamples(): Promise<Samples> {
  return JSON.parse(await readFile(join(FOLDER, "samples.json"), "utf8")) as Samples;
}

export async function addSamples(store: Store, currency: Currency): Promise<void> {
  const { receipts } = await loadSamples();
  for (const { photo, readings } of receipts) {
    const original = await readFile(join(FOLDER, photo));
    const { reading, verdict } = chooseReading(readings, currency);
    store.addSample(photo, original, await preparePhoto(original), {
      readings,
      printed: reading,
      isReady: verdict.ready,
    });
  }
}
