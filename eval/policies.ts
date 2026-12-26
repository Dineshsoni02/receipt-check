import type { Verdict } from "@/core/check";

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
    accepts: (verdict) => verdict.ready && holds(verdict, "paid"),
  },
  {
    name: "... and a sum confirms every quantity",
    accepts: (verdict) =>
      verdict.ready &&
      (holds(verdict, "count") ||
        verdict.receipt.lines.every((line, i) => !line.amount || holds(verdict, "line", i))),
  },
];

function holds({ sums }: Verdict, kind: string, line?: number): boolean {
  return sums.some((sum) => sum.kind === kind && sum.line === line && sum.holds);
}
