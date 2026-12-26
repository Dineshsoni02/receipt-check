import { checkReceipt, type Verdict } from "@/core/check";
import type { PrintedReceipt } from "@/core/receipt";
import type { TrueReceipt } from "./cord";
import { POLICIES, type Policy, PROVEN } from "./policies";
import { percent, share, table } from "./report";
import { type Mistake, mistakesIn, similarity } from "./right";
import { CORD_CURRENCY } from "./truth";

export interface Scored {
  id: string;
  reading: PrintedReceipt;
  truth: PrintedReceipt;
  verdict: Verdict;
  mistakes: Mistake[];
}

export function scoreAll(
  receipts: TrueReceipt[],
  readings: Record<string, PrintedReceipt>,
): Scored[] {
  return receipts.map(({ id, truth }) => {
    const reading = readings[id];
    if (!reading) throw new Error(`There is no reading of ${id}.`);
    const verdict = checkReceipt(reading, CORD_CURRENCY);
    return { id, reading, truth, verdict, mistakes: mistakesIn(reading, truth) };
  });
}

export function isRight({ mistakes }: Scored): boolean {
  return mistakes.length === 0;
}

/** Nothing but a quantity or a unit price is wrong, so the money in the books is right. */
function hasRightAmounts({ mistakes }: Scored): boolean {
  return mistakes.every((mistake) => mistake === "quantity" || mistake === "unit price");
}

/** The numbers that matter: what is trusted without a person, and how much of that is right. */
export function mainScores(all: Scored[]): string[] {
  const row = (policy: Policy) => {
    const accepted = all.filter(({ verdict }) => policy.accepts(verdict));
    const right = accepted.filter(isRight).length;
    return [
      policy.name,
      `${accepted.length} of ${all.length}`,
      share(right, accepted.length),
      accepted.length - right,
      accepted.filter((scored) => !hasRightAmounts(scored)).length,
    ];
  };
  return table(
    ["", "Need no person", "Of these right", "Wrong", "Wrong in an amount"],
    POLICIES.map(row),
  );
}

export function details(all: Scored[]): string[] {
  const ready = all.filter(({ verdict }) => PROVEN.accepts(verdict));
  const review = all.filter(({ verdict }) => !PROVEN.accepts(verdict));
  const count = (mistake: Mistake) => all.filter((s) => s.mistakes.includes(mistake)).length;
  const kinds = [...new Set(all.flatMap(({ mistakes }) => mistakes))];
  const names = all.filter(({ mistakes }) => !mistakes.includes("items")).flatMap(namePairs);
  const similar = names.filter(([read, real]) => similarity(read, real) >= 0.8).length;

  return [
    "## Wrong, but called ready",
    "",
    ...list(ready.filter((scored) => !isRight(scored)).map(described)),
    "",
    "## Right, but sent to a person",
    "",
    ...list(review.filter(isRight).map(({ id }) => id)),
    "",
    "## What was wrong in all readings",
    "",
    ...list(
      kinds.sort((a, b) => count(b) - count(a)).map((kind) => `${kind}: ${count(kind)} receipts`),
    ),
    "",
    `Item names where the amounts are right: ${similar} of ${names.length} (${percent(similar, names.length)}) have at least 80% of their characters in common with the label.`,
  ];
}

function described({ id, mistakes }: Scored): string {
  return `${id}: ${mistakes.join(", ")}`;
}

function list(entries: string[]): string[] {
  return entries.length > 0 ? entries.map((entry) => `- ${entry}`) : ["None."];
}

function namePairs({ reading, truth }: Scored): [string, string][] {
  const [read, real] = [reading, truth].map((receipt) =>
    checkReceipt(receipt, CORD_CURRENCY).receipt.lines.filter((line) => (line.amount ?? 0) > 0),
  );
  return (real ?? []).map((line, i) => [read?.[i]?.name ?? "", line.name]);
}
