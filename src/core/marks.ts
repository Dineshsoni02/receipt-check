import { fieldsOf, type Problem, type Sum, type Verdict } from "./check";
import type { Currency } from "./money";
import type { Field, Receipt } from "./receipt";
import { describeProblem } from "./words";

/** What to show next to the fields of a receipt. */
export interface Marks {
  /** What is wrong, at the field where a person would look for it. */
  notes: Map<Field, string[]>;
  /** All fields of the sums that fail. The wrong number is one of them, or it is missing. */
  suspects: Set<Field>;
  /** Fields that are the result of a sum that holds. */
  confirmed: Set<Field>;
}

export function marksOf(verdict: Verdict, currency: Currency): Marks {
  const { receipt, sums, problems } = verdict;
  const notes = new Map<Field, string[]>();
  for (const problem of problems) {
    const field = placeOf(problem, receipt);
    const sentence = describeProblem(problem, verdict, currency);
    notes.set(field, [...(notes.get(field) ?? []), sentence]);
  }
  const failing = sums.filter((sum) => !sum.holds);
  const holding = sums.filter((sum) => sum.holds);
  return {
    notes,
    suspects: new Set(failing.flatMap((sum) => fieldsOf(sum, receipt))),
    confirmed: new Set(holding.map((sum) => resultOf(sum, receipt))),
  };
}

function placeOf(problem: Problem, receipt: Receipt): Field {
  switch (problem.kind) {
    case "unreadable":
    case "unproven":
      return problem.field;
    case "missing":
      return problem.what === "total" ? "total" : "lines.0.amount";
    case "sum":
      return resultOf(problem.sum, receipt);
  }
}

function resultOf({ kind, line }: Sum, receipt: Receipt): Field {
  switch (kind) {
    case "line":
      return `lines.${line ?? 0}.amount`;
    case "items":
      return "subtotal";
    case "total":
      return receipt.total === null ? "paid" : "total";
    case "paid":
      return receipt.change === null ? "paid" : "change";
    case "count":
      return "itemCount";
  }
}
