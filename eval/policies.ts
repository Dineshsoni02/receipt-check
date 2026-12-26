import { isQuantityConfirmed, type Verdict } from "@/core/check";

/** Different answers to the question which receipts need no person. */
export interface Policy {
  name: string;
  accepts(verdict: Verdict): boolean;
}

export const TRUST_ALL: Policy = { name: "Trust every reading", accepts: () => true };

/** What the app does. */
export const PROVEN: Policy = {
  name: "Every amount is part of a sum that holds",
  accepts: (verdict) => verdict.ready,
};

export const POLICIES: Policy[] = [
  TRUST_ALL,
  {
    name: "Items, subtotal and total fit, everything else is ignored",
    accepts: ({ sums, problems }) =>
      sums.every((sum) => sum.holds || sum.kind === "paid" || sum.kind === "count") &&
      problems.every((problem) => problem.kind === "sum" || problem.kind === "unproven"),
  },
  PROVEN,
  {
    name: "... and the payment confirms the total",
    accepts: ({ ready, sums }) => ready && sums.some(({ kind, holds }) => kind === "paid" && holds),
  },
  {
    name: "... and a sum confirms every quantity",
    accepts: (verdict) =>
      verdict.ready &&
      verdict.receipt.lines.every(({ amount }, i) => !amount || isQuantityConfirmed(verdict, i)),
  },
];
