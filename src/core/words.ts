import type { Problem, Sum, Term, Verdict } from "./check";
import { type Currency, formatAmount } from "./money";
import { formatQuantity } from "./quantity";
import type { Field, SummaryField } from "./receipt";

const NAMES: Record<SummaryField | "items" | "itemCount", string> = {
  items: "items",
  subtotal: "subtotal",
  discount: "discount",
  service: "service charge",
  tax: "tax",
  rounding: "rounding",
  total: "total",
  paid: "payment",
  change: "change",
  itemCount: "number of items",
};

/** One sentence for a person or a model, with the exact numbers that contradict each other. */
export function describeProblem(
  problem: Problem,
  { receipt }: Verdict,
  currency: Currency,
): string {
  switch (problem.kind) {
    case "unreadable":
      return `The ${nameOf(problem.field)} isn't a number.`;
    case "missing":
      return problem.what === "items" ? "There are no items with an amount." : "There is no total.";
    case "unproven":
      return `The ${nameOf(problem.field)} isn't part of any sum, so it can't be checked.`;
    case "sum":
      return describeSum(problem.sum, receipt.lines[problem.sum.line ?? -1]?.name, currency);
  }
}

function describeSum(sum: Sum, itemName: string | undefined, currency: Currency): string {
  const { parts, result } = sum;
  const stated = result.reduce((total, { value }) => total + value, 0);
  if (sum.kind === "line") {
    const [quantity, unitPrice] = parts;
    const product = formatAmount(stated + sum.difference, currency);
    return (
      `"${itemName}": ${formatQuantity(quantity?.value ?? 0)} × ` +
      `${formatAmount(unitPrice?.value ?? 0, currency)} is ${product}, ` +
      `but its amount is ${formatAmount(stated, currency)}.`
    );
  }
  if (sum.kind === "count") {
    return (
      `The quantities add up to ${formatQuantity(stated + sum.difference)}, ` +
      `but the receipt counts ${formatQuantity(stated)}.`
    );
  }
  const verb = parts.length === 1 && parts[0]?.field === "items" ? "come to" : "comes to";
  return (
    `${capital(formula(parts))} ${verb} ${formatAmount(stated + sum.difference, currency)}, ` +
    `but ${formula(result)} is ${formatAmount(stated, currency)}.`
  );
}

/** Such as "the total" or "subtotal + tax − discount". */
function formula(terms: Term[]): string {
  const names = terms.map(({ field }) => (field === "items" ? "items" : nameOf(field)));
  if (names.length === 1) return `the ${names[0]}`;
  const signs = terms.map(({ value }, i) => (value < 0 ? "− " : i > 0 ? "+ " : ""));
  return names.map((name, i) => `${signs[i]}${name}`).join(" ");
}

export function nameOf(field: Field): string {
  if (!field.startsWith("lines.")) return NAMES[field as SummaryField | "itemCount"];
  const [, line, part] = field.split(".");
  const name = { quantity: "quantity", unitPrice: "unit price", amount: "amount" }[part ?? ""];
  return `${name} in line ${Number(line) + 1}`;
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
