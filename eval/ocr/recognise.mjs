/**
 * Reads the text on the CORD photos with PaddleOCR, on this computer and without a language model.
 * Usage: node recognise.mjs <validation|test>. Writes ../saved/ocr-<part>.json.
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import Ocr from "@gutenye/ocr-node";
import sharp from "sharp";

/** 1280 and 1920 pixels gave about the same results on the validation part. */
const LONG_SIDE = 1600;

const part = process.argv[2];
if (!["validation", "test"].includes(part)) throw new Error("Usage: node recognise.mjs <part>");

const photos = new URL("../cord/", import.meta.url);
const ocr = await Ocr.create({ onnxOptions: { intraOpNumThreads: 2, interOpNumThreads: 1 } });

async function pixels(photo, angle) {
  const { data, info } = await sharp(photo)
    .resize({ width: LONG_SIDE, height: LONG_SIDE, fit: "inside" })
    .rotate(angle, { background: "#808080" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** The middle tilt of all long texts, in degrees. */
function tiltOf(texts) {
  const tilts = texts
    .map(({ box: [[x1, y1], [x2, y2], , [, y4]] }) => ({
      long: x2 - x1 > 4 * Math.abs(y4 - y1),
      degrees: (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI,
    }))
    .filter(({ long }) => long)
    .map(({ degrees }) => degrees)
    .sort((a, b) => a - b);
  return tilts[Math.floor(tilts.length / 2)] ?? 0;
}

const files = (await readdir(photos)).filter((f) => f.startsWith(part) && f.endsWith(".jpg"));
const saved = {};
for (const name of files.sort()) {
  const started = Date.now();
  const photo = await readFile(new URL(name, photos));
  const tilt = tiltOf((await ocr.detect(await pixels(photo, 0))).texts);
  const { texts } = await ocr.detect(await pixels(photo, -tilt));
  saved[name.replace(".jpg", "")] = texts
    .map(({ text, mean, box }) => ({
      text,
      sure: Math.round(mean * 100) / 100,
      box: [box[0][0], box[0][1], box[2][0], box[2][1]].map(Math.round),
    }))
    .sort((a, b) => a.box[1] - b.box[1]);
  console.log(
    `${name}: ${texts.length} lines, tilt ${tilt.toFixed(1)}, ${Date.now() - started} ms`,
  );
}

const lines = Object.entries(saved).map(
  ([id, texts]) => `${JSON.stringify(id)}: ${JSON.stringify(texts)}`,
);
await writeFile(
  new URL(`../saved/ocr-${part}.json`, import.meta.url),
  `{\n${lines.join(",\n")}\n}\n`,
);
process.exit(0);
