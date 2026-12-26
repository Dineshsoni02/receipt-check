import { type Amount, type Currency, parseAmount } from "./money";
import { parseQuantity, type Thousandths } from "./quantity";

/**
 * One printed row. A discount under an item is a row of its own with a negative amount, because
 * that is how tills print it.
 */
export interface PrintedLine {
  name: string;
  quantity: string;
  unitPrice: string;
  amount: string;
}

/** The amounts below the items. */
export const SUMMARY_FIELDS = [
  "subtotal",
  "discount",
  "service",
  "tax",
  "rounding",
  "total",
  "paid",
  "change",
] as const;
export type SummaryField = (typeof SUMMARY_FIELDS)[number];

/**
 * A receipt as text, copied the way it is printed. Empty means not printed. Two taxes or two
 * payments go into one field with a plus sign: `2,500 + 2,500`.
 */
export type PrintedReceipt = Record<SummaryField | "itemCount", string> & { lines: PrintedLine[] };

export interface Line {
  name: string;
  quantity: Thousandths | null;
  unitPrice: Amount | null;
  amount: Amount | null;
}

/** The same receipt as numbers. Discount, payment and change are never negative here. */
export type Receipt = Record<SummaryField, Amount | null> & {
  lines: Line[];
  itemCount: Thousandths | null;
};

export type LineField = "quantity" | "unitPrice" | "amount";
export type Field = SummaryField | "itemCount" | `lines.${number}.${LineField}`;

export interface Interpretation {
  receipt: Receipt;
  /** Fields with text that isn't a number. */
  unreadable: Field[];
}

export const EMPTY_LINE: PrintedLine = { name: "", quantity: "", unitPrice: "", amount: "" };

export const EMPTY_RECEIPT: PrintedReceipt = {
  lines: [],
  subtotal: "",
  discount: "",
  service: "",
  tax: "",
  rounding: "",
  total: "",
  paid: "",
  change: "",
  itemCount: "",
};

export function interpret(printed: PrintedReceipt, currency: Currency): Interpretation {
  const unreadable: Field[] = [];

  function read(field: Field, text: string, parse: (text: string) => number | null) {
    if (isBlank(text)) return null;
    const value = parse(text);
    if (value === null) unreadable.push(field);
    return value;
  }
  const amount = (field: Field, text: string) =>
    read(field, text, (t) => parseAmounts(t, currency));

  const lines = printed.lines.map((line, i) => ({
    name: line.name.trim(),
    quantity: read(`lines.${i}.quantity`, line.quantity, parseQuantity),
    unitPrice: amount(`lines.${i}.unitPrice`, line.unitPrice),
    amount: amount(`lines.${i}.amount`, line.amount),
  }));
  const receipt: Receipt = {
    lines,
    subtotal: amount("subtotal", printed.subtotal),
    discount: withoutSign(amount("discount", printed.discount)),
    service: amount("service", printed.service),
    tax: amount("tax", printed.tax),
    rounding: amount("rounding", printed.rounding),
    total: amount("total", printed.total),
    // Some receipts only say how it was paid, such as "GO-PAY".
    paid: withoutSign(amount("paid", /\d/.test(printed.paid) ? printed.paid : "")),
    change: withoutSign(amount("change", printed.change)),
    itemCount: read("itemCount", printed.itemCount, parseQuantity),
  };
  return { receipt, unreadable };
}

/** Tills print a lone dash where there is nothing to pay. */
function isBlank(text: string): boolean {
  return /^[-–—\s]*$/.test(text);
}

function parseAmounts(text: string, currency: Currency): Amount | null {
  const parts = text.replace(/^\s*\+/, "").split("+");
  const amounts = parts.map((part) => parseAmount(part, currency));
  return amounts.reduce((sum, part) => (sum === null || part === null ? null : sum + part), 0);
}

function withoutSign(amount: Amount | null): Amount | null {
  return amount === null ? null : Math.abs(amount);
}
