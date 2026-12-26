/**
 * Puts typical reading errors into the true receipts and counts which of them the check notices.
 * No reader is involved. Usage: npm run eval:simulate -- <validation|test>
 */
import { checkReceipt } from "@/core/check";
import { loadReceipts, splitFrom } from "./cord";
import { ERROR_KINDS } from "./errors";
import { POLICIES } from "./policies";
import { seeded } from "./random";
import { percent, saveReport, table } from "./report";
import { mistakesIn } from "./right";
import { CORD_CURRENCY } from "./truth";

const SEED = 1;
/** How often each kind of error is put into each receipt, at random places. */
const DRAWS = 20;

const split = splitFrom(process.argv[2]);
const receipts = await loadReceipts(split);
const random = seeded(SEED);

const correct = receipts.map(({ truth }) => checkReceipt(truth, CORD_CURRENCY));
const accepted = POLICIES.map((policy) => correct.filter((v) => policy.accepts(v)).length);

const rows = ERROR_KINDS.map((kind) => {
  const missed = POLICIES.map(() => 0);
  let errors = 0;
  for (const { truth } of receipts) {
    for (let i = 0; i < DRAWS; i++) {
      const reading = kind.apply(truth, random);
      // Some changes do no harm, such as another way to write a zero.
      if (!reading || mistakesIn(reading, truth).length === 0) continue;
      errors++;
      const verdict = checkReceipt(reading, CORD_CURRENCY);
      POLICIES.forEach((policy, p) => {
        if (policy.accepts(verdict)) missed[p] = (missed[p] ?? 0) + 1;
      });
    }
  }
  return [kind.name, errors, ...missed.map((count) => percent(count, errors, 1))];
});

const letters = POLICIES.map((_, i) => String.fromCharCode(65 + i));
await saveReport(`simulation-${split}`, [
  `# Simulated reading errors, ${split} part`,
  "",
  `Made by \`npm run eval:simulate -- ${split}\`. The errors are synthetic: each kind was put ${DRAWS} times into each of the ${receipts.length} true receipts, at random places (seed ${SEED}).`,
  "",
  "A receipt needs no person if:",
  "",
  ...POLICIES.map((policy, i) => `- **${letters[i]}**: ${policy.name}`),
  "",
  "The first row shows how many true receipts each rule lets through. The others show how many of the wrong readings it lets through as well.",
  "",
  ...table(
    ["", "Readings", ...letters],
    [
      ["No error", receipts.length, ...accepted.map((count) => percent(count, receipts.length))],
      ...rows,
    ],
  ),
]);
