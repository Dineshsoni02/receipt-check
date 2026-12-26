import { formatAmount } from "@/core/money";
import {
  EMPTY_RECEIPT,
  interpret,
  type PrintedLine,
  type PrintedReceipt,
  type Receipt,
  type SummaryField,
} from "@/core/receipt";
import { pick, type Random } from "./random";
import { CORD_CURRENCY } from "./truth";

/** A typical way to misread a receipt. */
export interface ErrorKind {
  name: string;
  /** Returns the receipt with the error in it, or null if this error can't happen on it. */
  apply(truth: PrintedReceipt, random: Random): PrintedReceipt | null;
}

export const ERROR_KINDS: ErrorKind[] = [
  { name: "Wrong digit in an item amount", apply: inLine((line, r) => wrongDigit(line.amount, r)) },
  { name: "Wrong digit in the subtotal", apply: inSummary(["subtotal"], wrongDigit) },
  {
    name: "Wrong digit in the tax, service charge or discount",
    apply: inSummary(["tax", "service", "discount"], wrongDigit),
  },
  { name: "Wrong digit in the total", apply: inSummary(["total"], wrongDigit) },
  {
    name: "Lost digit in an item amount or the total",
    apply: (truth, random) =>
      random() < 0.5
        ? inLine((line, r) => lostDigit(line.amount, r))(truth, random)
        : inSummary(["total"], lostDigit)(truth, random),
  },
  {
    name: "Item missing",
    apply: (truth, random) => {
      const i = pick(pricedLines(truth), random);
      if (i === undefined) return null;
      return { ...truth, lines: truth.lines.filter((_, k) => k !== i) };
    },
  },
  {
    name: "Item read twice",
    apply: (truth, random) => {
      const i = pick(pricedLines(truth), random);
      if (i === undefined) return null;
      return {
        ...truth,
        lines: truth.lines.flatMap((line, k) => (k === i ? [line, line] : [line])),
      };
    },
  },
  {
    name: "Tax, service charge or discount left out",
    apply: inSummary(["tax", "service", "discount"], () => ""),
  },
  {
    name: "Payment taken for the total",
    apply: (truth) => {
      const { paid, total } = numbers(truth);
      return paid && paid !== total ? { ...truth, total: truth.paid } : null;
    },
  },
  {
    // On test-083 the left edge of the photo is cut off, and the reader without a model did this.
    name: "Subtotal taken for the total, and nothing below it read",
    apply: (truth) => {
      const { subtotal, total } = numbers(truth);
      if (subtotal === null || subtotal === total) return null;
      return { ...EMPTY_RECEIPT, lines: truth.lines, total: truth.subtotal };
    },
  },
  {
    name: "Tax and service charge mixed up",
    apply: (truth) => {
      const { tax, service } = numbers(truth);
      if (!tax || !service || tax === service) return null;
      return { ...truth, tax: truth.service, service: truth.tax };
    },
  },
  { name: "Subtotal left out", apply: inSummary(["subtotal"], () => "") },
  {
    name: "Wrong quantity, unit price printed",
    apply: inLine((line, r) => (line.unitPrice ? wrongQuantity(line, r) : null), "quantity"),
  },
  {
    name: "Wrong quantity, no unit price",
    apply: inLine((line, r) => (line.unitPrice ? null : wrongQuantity(line, r)), "quantity"),
  },
  { name: "Amounts of two items swapped", apply: swapped },
  { name: "Two wrong amounts that cancel out", apply: cancellingOut },
  {
    name: "Item missing, and the sums calculated to fit",
    apply: (truth, random) => {
      const i = pick(pricedLines(truth), random);
      if (i === undefined || pricedLines(truth).length === 1) return null;
      const missing = amountsOf(truth)[i] ?? 0;
      return madeToFit({ ...truth, lines: truth.lines.filter((_, k) => k !== i) }, -missing);
    },
  },
  {
    name: "Wrong digit in an item amount, and the sums calculated to fit",
    apply: (truth, random) => {
      const wrong = inLine((line, r) => wrongDigit(line.amount, r))(truth, random);
      return wrong && madeToFit(wrong, sum(amountsOf(wrong)) - sum(amountsOf(truth)));
    },
  },
];

const LOOK_ALIKES: Record<string, string> = {
  "0": "689",
  "1": "47",
  "2": "7",
  "3": "589",
  "4": "19",
  "5": "368",
  "6": "058",
  "7": "12",
  "8": "0356",
  "9": "0348",
};

function wrongDigit(text: string, random: Random): string | null {
  const positions = [...text].flatMap((char, i) => (char in LOOK_ALIKES ? [i] : []));
  const i = pick(positions, random);
  if (i === undefined) return null;
  const digit = pick([...(LOOK_ALIKES[text.charAt(i)] ?? "")], random) ?? "";
  return text.slice(0, i) + digit + text.slice(i + 1);
}

function lostDigit(text: string, random: Random): string | null {
  const positions = [...text].flatMap((char, i) => (/\d/.test(char) ? [i] : []));
  const i = pick(positions, random);
  if (i === undefined || positions.length < 2) return null;
  return text.slice(0, i) + text.slice(i + 1);
}

function wrongQuantity(line: PrintedLine, random: Random): string {
  const others = ["1", "2", "3", "4", "7"].filter((digit) => !line.quantity.includes(digit));
  return pick(others, random) ?? "9";
}

/** Changes one text on a random line that has an amount. */
function inLine(
  change: (line: PrintedLine, random: Random) => string | null,
  field: "amount" | "quantity" = "amount",
): ErrorKind["apply"] {
  return (truth, random) => {
    const possible = pricedLines(truth).filter((i) => {
      const line = truth.lines[i];
      return line && change(line, random) !== null;
    });
    const i = pick(possible, random);
    const line = i === undefined ? undefined : truth.lines[i];
    if (!line) return null;
    const text = change(line, random) ?? "";
    return { ...truth, lines: truth.lines.map((l, k) => (k === i ? { ...l, [field]: text } : l)) };
  };
}

/** Changes one of these fields, if the receipt has any of them. */
function inSummary(
  fields: SummaryField[],
  change: (text: string, random: Random) => string | null,
): ErrorKind["apply"] {
  return (truth, random) => {
    const receipt = numbers(truth);
    const field = pick(
      fields.filter((f) => receipt[f]),
      random,
    );
    const text = field && change(truth[field], random);
    return field && text !== null && text !== undefined ? { ...truth, [field]: text } : null;
  };
}

function swapped(truth: PrintedReceipt, random: Random): PrintedReceipt | null {
  const amounts = amountsOf(truth);
  const pairs = pricedLines(truth).flatMap((i) =>
    pricedLines(truth)
      .filter((k) => k > i && amounts[k] !== amounts[i])
      .map((k) => [i, k] as const),
  );
  const pair = pick(pairs, random);
  if (!pair) return null;
  const [a, b] = pair;
  const text = (i: number) => truth.lines[i]?.amount ?? "";
  return withAmounts(truth, new Map([[a, text(b)], [b, text(a)]])); // prettier-ignore
}

function cancellingOut(truth: PrintedReceipt, random: Random): PrintedReceipt | null {
  const first = inLine((line, r) => wrongDigit(line.amount, r))(truth, random);
  if (!first) return null;
  const before = amountsOf(truth);
  const difference = sum(amountsOf(first)) - sum(before);
  const others = pricedLines(truth).filter(
    (i) => first.lines[i] === truth.lines[i] && (before[i] ?? 0) > difference,
  );
  const i = pick(others, random);
  if (i === undefined || difference === 0) return null;
  return withAmounts(first, new Map([[i, written((before[i] ?? 0) - difference)]]));
}

/** What a reader does that calculates the subtotal and the total instead of reading them. */
function madeToFit(wrong: PrintedReceipt, difference: number): PrintedReceipt | null {
  const receipt = numbers(wrong);
  if (difference === 0 || receipt.total === null) return null;
  return {
    ...wrong,
    subtotal: receipt.subtotal === null ? "" : written(receipt.subtotal + difference),
    total: written(receipt.total + difference),
  };
}

function withAmounts(receipt: PrintedReceipt, amounts: Map<number, string>): PrintedReceipt {
  const lines = receipt.lines.map((line, i) => ({
    ...line,
    amount: amounts.get(i) ?? line.amount,
  }));
  return { ...receipt, lines };
}

function amountsOf(receipt: PrintedReceipt): number[] {
  return numbers(receipt).lines.map((line) => line.amount ?? 0);
}

function pricedLines(receipt: PrintedReceipt): number[] {
  return amountsOf(receipt).flatMap((amount, i) => (amount > 0 ? [i] : []));
}

function numbers(receipt: PrintedReceipt): Receipt {
  return interpret(receipt, CORD_CURRENCY).receipt;
}

function written(amount: number): string {
  return formatAmount(amount, CORD_CURRENCY);
}

function sum(amounts: number[]): number {
  return amounts.reduce((a, b) => a + b, 0);
}
