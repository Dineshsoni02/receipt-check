import type { Amount, Currency } from "./money";
import {
  type Field,
  interpret,
  type PrintedReceipt,
  type Receipt,
  type SummaryField,
} from "./receipt";

export interface Term {
  /** "items" stands for the amounts of all lines together. */
  field: Field | "items";
  /** Negative when it is taken off. In thousandths for quantities. */
  value: number;
}

/**
 * Something the receipt says twice. The parts are added up, except for "line", where they are
 * quantity times unit price.
 */
export interface Sum {
  kind: "line" | "items" | "total" | "paid" | "count";
  line?: number;
  parts: Term[];
  result: Term[];
  /** How far the parts are above the printed result. */
  difference: number;
  holds: boolean;
}

export type Problem =
  | { kind: "unreadable"; field: Field }
  | { kind: "missing"; what: "items" | "total" }
  | { kind: "sum"; sum: Sum }
  | { kind: "unproven"; field: Field };

export interface Verdict {
  receipt: Receipt;
  sums: Sum[];
  /** The amount for the books. Some tills only print what was paid and the change. */
  total: Amount | null;
  /** Why a person has to look at this receipt. */
  problems: Problem[];
  /** Every amount is part of a sum that holds, and no sum fails. */
  ready: boolean;
  /** A person may confirm a receipt that doesn't add up, but not without a total. */
  confirmable: boolean;
}

/**
 * Tills print the same sums in different ways. Without these, right readings would look wrong.
 * Every extra way also gives a wrong reading another chance to pass, so there are only those that
 * real receipts use.
 */
interface Layout {
  /**
   * The discount is taken off after the subtotal or before it. "repeated" means that it is printed
   * twice, under its item and again below the subtotal, but only counts once.
   */
  discount: "after subtotal" | "before subtotal" | "repeated";
  /** "in items": the prices contain the tax, but the subtotal doesn't. "included": both do. */
  tax: "added" | "in items" | "included";
  rounding: { place: "before total" | "after total" | "ignored"; sign: 1 | -1 };
}

/** A larger "rounding" would make any wrong receipt add up. */
const MOST_ROUNDING = 0.01;

export function checkReceipt(printed: PrintedReceipt, currency: Currency): Verdict {
  const { receipt, unreadable } = interpret(printed, currency);
  const { step } = currency;

  const candidates = layoutsOf(receipt).map((layout) => totalSums(receipt, layout, step));
  const best = candidates.reduce((a, b) => (weight(b) < weight(a) ? b : a));
  const sums = [...lineSums(receipt, step), ...best.sums, ...countSum(receipt)];

  const total = totalOf(resultOf(receipt)) || null;

  const problems: Problem[] = [
    ...unreadable.map((field) => ({ kind: "unreadable" as const, field })),
    ...missing(receipt, total),
    ...sums.filter((sum) => !sum.holds).map((sum) => ({ kind: "sum" as const, sum })),
    ...best.unproven.map((field) => ({ kind: "unproven" as const, field })),
  ];
  return {
    receipt,
    sums,
    total,
    problems,
    ready: problems.length === 0,
    confirmable: total !== null && unreadable.length === 0,
  };
}

/** All fields that take part in a sum, with "items" spelled out as the line amounts. */
export function fieldsOf(sum: Sum, receipt: Receipt): Field[] {
  return [...sum.parts, ...sum.result].flatMap(({ field }) =>
    field === "items" ? receipt.lines.map((_, i): Field => `lines.${i}.amount`) : [field],
  );
}

/**
 * Whether a sum confirms the quantity of a line. Most receipts print neither unit prices nor a
 * count, so this is reported instead of sending them all to a person.
 */
export function isQuantityConfirmed({ sums }: Verdict, line: number): boolean {
  return sums.some(
    ({ kind, line: ofLine, holds }) =>
      holds && (kind === "count" || (kind === "line" && ofLine === line)),
  );
}

function missing(receipt: Receipt, total: Amount | null): Problem[] {
  const problems: Problem[] = [];
  if (!receipt.lines.some((line) => line.amount)) problems.push({ kind: "missing", what: "items" });
  if (total === null || total < 0) problems.push({ kind: "missing", what: "total" });
  return problems;
}

function lineSums(receipt: Receipt, step: Amount): Sum[] {
  return receipt.lines.flatMap((line, i): Sum[] => {
    if (line.unitPrice === null || line.amount === null) return [];
    const quantity = line.quantity ?? 1000;
    const product = Number((BigInt(quantity) * BigInt(line.unitPrice) + 500n) / 1000n);
    const difference = product - line.amount;
    return [
      {
        kind: "line",
        line: i,
        parts: [
          { field: `lines.${i}.quantity`, value: quantity },
          { field: `lines.${i}.unitPrice`, value: line.unitPrice },
        ],
        result: [{ field: `lines.${i}.amount`, value: line.amount }],
        difference,
        holds: Math.abs(difference) <= step,
      },
    ];
  });
}

/** Some tills leave rows out of the count that cost nothing or have no quantity of their own. */
function countSum({ lines, itemCount }: Receipt): Sum[] {
  if (itemCount === null) return [];
  const all = lines.flatMap((line, i): (Term & { printed: boolean; free: boolean })[] =>
    line.amount === null || line.amount < 0
      ? []
      : [
          {
            field: `lines.${i}.quantity`,
            value: line.quantity ?? 1000,
            printed: line.quantity !== null,
            free: line.amount === 0,
          },
        ],
  );
  const ways = [all, all.filter((row) => !row.free), all.filter((row) => row.printed)];
  const matching = ways.find((rows) => totalOf(rows) === itemCount);
  const parts = (matching ?? all).map(({ field, value }) => ({ field, value }));
  return [
    {
      kind: "count",
      parts,
      result: [{ field: "itemCount", value: itemCount }],
      difference: totalOf(parts) - itemCount,
      holds: matching !== undefined,
    },
  ];
}

function layoutsOf(receipt: Receipt): Layout[] {
  const { discount, tax, rounding } = receipt;
  const taken = receipt.lines.reduce((sum, { amount }) => sum + Math.min(amount ?? 0, 0), 0);
  const discounts: Layout["discount"][] = ["after subtotal"];
  if (discount) discounts.push("before subtotal");
  if (discount && discount === -taken) discounts.push("repeated");

  const taxes: Layout["tax"][] = tax ? ["added", "in items", "included"] : ["added"];

  let roundings: Layout["rounding"][] = [{ place: "ignored", sign: 1 }];
  if (rounding && Math.abs(rounding) <= totalOf(resultOf(receipt)) * MOST_ROUNDING) {
    // Many tills leave out the sign. Then both are tried.
    const signs = rounding < 0 ? ([1] as const) : ([1, -1] as const);
    roundings = (["before total", "after total"] as const).flatMap((place) =>
      signs.map((sign) => ({ place, sign })),
    );
  }
  return discounts.flatMap((d) =>
    taxes.flatMap((t) => roundings.map((r) => ({ discount: d, tax: t, rounding: r }))),
  );
}

interface TotalSums {
  sums: Sum[];
  unproven: Field[];
}

/** Fewer failing sums first, then fewer amounts that no sum covers. */
function weight({ sums, unproven }: TotalSums): number {
  return sums.filter((sum) => !sum.holds).length * 100 + unproven.length;
}

/** The chain from the items over the subtotal to the total, and from there to the payment. */
function totalSums(receipt: Receipt, layout: Layout, step: Amount): TotalSums {
  const { subtotal, total, paid, change } = receipt;
  const sums: Sum[] = [];
  const unproven: Field[] = [];

  const term = (field: SummaryField, sign: 1 | -1 = 1) => termOf(receipt, field, sign);
  const items: Term = {
    field: "items",
    value: receipt.lines.reduce((sum, { amount }) => {
      const repeated = layout.discount === "repeated" && (amount ?? 0) < 0;
      return sum + (repeated ? 0 : (amount ?? 0));
    }, 0),
  };
  const discount = term("discount", -1);
  const tax = term("tax");
  const rounding = term("rounding", layout.rounding.sign);
  const add = (kind: Sum["kind"], parts: Term[], result: Term[]) => {
    const difference = totalOf(parts) - totalOf(result);
    sums.push({ kind, parts, result, difference, holds: Math.abs(difference) <= step });
  };

  const roundedTotal = layout.rounding.place === "before total" ? rounding : [];
  const discountFirst = layout.discount === "before subtotal";
  if (subtotal !== null) {
    add(
      "items",
      [items, ...(discountFirst ? discount : [])],
      [...term("subtotal"), ...(layout.tax === "in items" ? tax : [])],
    );
  }
  const result = resultOf(receipt);
  if (result.length > 0) {
    const taxCounts = layout.tax === "added" || (layout.tax === "in items" && subtotal !== null);
    if (!taxCounts) unproven.push("tax");
    add(
      "total",
      [
        ...(subtotal === null ? [items] : term("subtotal")),
        ...(subtotal !== null && discountFirst ? [] : discount),
        ...term("service"),
        ...(taxCounts ? tax : []),
        ...roundedTotal,
      ],
      result,
    );
  }

  const roundedPayment = layout.rounding.place === "after total" ? rounding : [];
  // Without a line for the change, another payment doesn't contradict anything: it can be a note
  // that was too large or one of two payments. A few tills print the amount due as "paid" beside
  // the change for a note. That looks like a payment taken for the total, so a person has to look.
  const isExact = Math.abs((paid ?? 0) - (total ?? 0)) <= step;
  if (paid && total && (isExact || change !== null)) {
    add("paid", paymentOf(receipt), [...term("total"), ...roundedPayment]);
  } else {
    unproven.push(...roundedPayment.map(() => "rounding" as const));
  }
  if (layout.rounding.place === "ignored" && receipt.rounding) unproven.push("rounding");
  return { sums, unproven };
}

function resultOf(receipt: Receipt): Term[] {
  return receipt.total === null ? paymentOf(receipt) : termOf(receipt, "total");
}

function paymentOf(receipt: Receipt): Term[] {
  return [...termOf(receipt, "paid"), ...termOf(receipt, "change", -1)];
}

/** Amounts of zero are left out, because they don't change a sum. */
function termOf(receipt: Receipt, field: SummaryField, sign: 1 | -1 = 1): Term[] {
  const amount = receipt[field];
  return amount ? [{ field, value: amount * sign }] : [];
}

function totalOf(terms: Term[]): number {
  return terms.reduce((sum, term) => sum + term.value, 0);
}
