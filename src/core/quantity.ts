/** A quantity in whole thousandths, because scales print three decimals: `0,292 kg` is 292. */
export type Thousandths = number;

/**
 * Reads quantities as tills print them: `2`, `1X`, `x1`, `2 pcs`, `0,292`. A separator always starts
 * the decimals here, so `1.000` is one. If it meant a thousand, the line wouldn't add up.
 */
export function parseQuantity(text: string): Thousandths | null {
  const match = text
    .normalize("NFKC")
    .replace(/[−–—]/g, "-")
    .match(/^[^\d.,-]*(-?)\s*(\d{0,6})(?:[.,](\d{1,3}))?[^\d.,]*$/);
  if (!match) return null;
  const [, minus, whole = "", decimals = ""] = match;
  if (whole === "" && decimals === "") return null;
  const thousandths = Number(whole) * 1000 + Number(decimals.padEnd(3, "0"));
  return minus && thousandths > 0 ? -thousandths : thousandths;
}

export function formatQuantity(quantity: Thousandths): string {
  return String(quantity / 1000);
}
