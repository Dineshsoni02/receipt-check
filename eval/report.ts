import { mkdir, writeFile } from "node:fs/promises";

const FOLDER = new URL("./results/", import.meta.url);

/** Saves the lines as eval/results/<name>.md and prints them. */
export async function saveReport(name: string, lines: string[]): Promise<void> {
  await mkdir(FOLDER, { recursive: true });
  const text = `${lines.join("\n")}\n`;
  await writeFile(new URL(`${name}.md`, FOLDER), text);
  console.log(text);
}

export function table(head: string[], rows: (string | number)[][]): string[] {
  const line = (cells: (string | number)[]) => `| ${cells.join(" | ")} |`;
  const align = head.map((_, i) => (i === 0 ? "---" : "---:"));
  return [line(head), line(align), ...rows.map(line)];
}

export function percent(part: number, whole: number, digits = 0): string {
  return whole === 0 ? "–" : `${((100 * part) / whole).toFixed(digits)}%`;
}

/** Such as "58 of 65 (89%, 79–95%)", with the 95% interval by Wilson for small samples. */
export function share(part: number, whole: number): string {
  if (whole === 0) return "0 of 0";
  const z = 1.96;
  const p = part / whole;
  const middle = p + z ** 2 / (2 * whole);
  const width = z * Math.sqrt((p * (1 - p)) / whole + z ** 2 / (4 * whole ** 2));
  const [low, high] = [middle - width, middle + width].map((bound) =>
    ((100 * bound) / (1 + z ** 2 / whole)).toFixed(0),
  );
  return `${part} of ${whole} (${percent(part, whole)}, ${low}–${high}%)`;
}
