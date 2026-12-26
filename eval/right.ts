import { checkReceipt } from "@/core/check";
import type { PrintedReceipt } from "@/core/receipt";
import { CORD_CURRENCY } from "./truth";

export type Mistake =
  | "items"
  | "quantity"
  | "unit price"
  | "subtotal"
  | "discount"
  | "service charge"
  | "tax"
  | "total";

/**
 * Compares a reading with the truth by the rule in eval/README.md. An empty list means that the
 * reading is right: a bookkeeper could take it over without changing a number.
 */
export function mistakesIn(reading: PrintedReceipt, truth: PrintedReceipt): Mistake[] {
  const read = entryOf(reading);
  const real = entryOf(truth);
  const mistakes: Mistake[] = [];

  if (!same(read.amounts, real.amounts)) mistakes.push("items");
  else {
    if (!same(read.quantities, real.quantities)) mistakes.push("quantity");
    const wrongPrice = (price: number | null, i: number) =>
      price !== null && real.unitPrices[i] !== null && price !== real.unitPrices[i];
    if (read.unitPrices.some(wrongPrice)) mistakes.push("unit price");
  }
  const expectedSubtotal = real.subtotal ?? read.subtotal;
  const inventedSubtotal = real.subtotal === null && read.subtotal !== null;
  if (
    read.subtotal !== expectedSubtotal ||
    (inventedSubtotal && !real.sumsOfItems.includes(read.subtotal ?? 0))
  ) {
    mistakes.push("subtotal");
  }
  if (read.discount !== real.discount) mistakes.push("discount");
  if (read.service !== real.service) mistakes.push("service charge");
  if (read.tax !== real.tax) mistakes.push("tax");
  if (read.total !== real.total) mistakes.push("total");
  return mistakes;
}

/** What ends up in the books, no matter how the receipt lays it out. */
function entryOf(printed: PrintedReceipt) {
  const { receipt, total } = checkReceipt(printed, CORD_CURRENCY);
  const items = receipt.lines.filter((line) => (line.amount ?? 0) > 0);
  const gross = items.reduce((sum, line) => sum + (line.amount ?? 0), 0);
  const net = receipt.lines.reduce((sum, line) => sum + (line.amount ?? 0), 0);
  const underItems = gross - net;
  const belowSubtotal = receipt.discount ?? 0;
  return {
    amounts: items.map((line) => line.amount),
    quantities: items.map((line) => line.quantity ?? 1000),
    unitPrices: items.map((line) => line.unitPrice),
    sumsOfItems: [gross, net],
    subtotal: receipt.subtotal,
    // The same discount can be printed under its item and again below the subtotal.
    discount: underItems === belowSubtotal ? underItems : underItems + belowSubtotal,
    service: receipt.service ?? 0,
    tax: receipt.tax ?? 0,
    total,
  };
}

function same<T>(a: T[], b: T[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

/** The share of characters that two names have in common, from 0 to 1. */
export function similarity(a: string, b: string): number {
  const [x, y] = [a, b].map((name) => name.toLowerCase().replace(/[^a-z0-9]/g, "")) as [
    string,
    string,
  ];
  const longest = Math.max(x.length, y.length);
  return longest === 0 ? 1 : 1 - distance(x, y) / longest;
}

/** Levenshtein distance. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const replaced = (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      next.push(Math.min(replaced, (row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1));
    }
    row = next;
  }
  return row[b.length] ?? 0;
}
