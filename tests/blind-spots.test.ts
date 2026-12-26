import { describe, expect, it } from "vitest";
import { seeded } from "../eval/random";
import { checkReceipt } from "@/core/check";
import { formatAmount } from "@/core/money";
import { EMPTY_LINE, type PrintedReceipt, type SummaryField } from "@/core/receipt";
import { IDR, problemsOf, receipt } from "./helpers";

/** A made-up receipt that adds up, with a random choice of the parts that tills print. */
function madeUp(random: () => number): PrintedReceipt {
  const rupiah = (most: number) => (1 + Math.floor(random() * most)) * 100_00;
  const text = (amount: number) => formatAmount(amount, IDR);
  const lines = Array.from({ length: 1 + Math.floor(random() * 6) }, (_, i) => {
    const quantity = 1 + Math.floor(random() * 4);
    const unitPrice = rupiah(500);
    return {
      name: `Item ${i + 1}`,
      quantity: String(quantity),
      unitPrice: random() < 0.5 ? text(unitPrice) : "",
      amount: text(quantity * unitPrice),
      value: quantity * unitPrice,
    };
  });
  const subtotal = lines.reduce((sum, line) => sum + line.value, 0);
  const service = random() < 0.3 ? rupiah(50) : 0;
  const tax = random() < 0.5 ? rupiah(50) : 0;
  const total = subtotal + service + tax;
  const change = rupiah(100);
  const payment = random() < 0.5;
  return receipt(
    lines.map((line) => [line.quantity, line.name, line.unitPrice, line.amount]),
    {
      subtotal: random() < 0.6 ? text(subtotal) : "",
      service: service ? text(service) : "",
      tax: tax ? text(tax) : "",
      total: text(total),
      paid: payment ? text(total + change) : "",
      change: payment ? text(change) : "",
    },
  );
}

describe("a single wrong amount", () => {
  it("is always noticed, on 300 made-up receipts", () => {
    const random = seeded(7);
    for (let n = 0; n < 300; n++) {
      const truth = madeUp(random);
      expect(problemsOf(truth)).toEqual([]);

      const off = (text: string) => {
        const wrong = 2_00 + Math.floor(random() * 90_000_00);
        return formatAmount((checkReceipt(truth, IDR).total ?? 0) + wrong, IDR) || text;
      };
      const inLines = truth.lines.map((_, i) => ({
        ...truth,
        lines: truth.lines.map((line, k) =>
          k === i ? { ...line, amount: off(line.amount) } : line,
        ),
      }));
      const below = (["subtotal", "service", "tax", "total"] satisfies SummaryField[])
        .filter((field) => truth[field] !== "")
        .map((field) => ({ ...truth, [field]: off(truth[field]) }));
      for (const wrong of [...inLines, ...below]) {
        expect(checkReceipt(wrong, IDR).ready, JSON.stringify(wrong)).toBe(false);
      }
    }
  });

  it("is noticed when a line is missing or doubled", () => {
    const random = seeded(8);
    for (let n = 0; n < 300; n++) {
      const truth = madeUp(random);
      const [first = EMPTY_LINE, ...rest] = truth.lines;
      expect(checkReceipt({ ...truth, lines: rest }, IDR).ready).toBe(false);
      expect(checkReceipt({ ...truth, lines: [first, ...truth.lines] }, IDR).ready).toBe(false);
    }
  });
});

/**
 * These readings are wrong and still count as ready. The tests are here so that the limits in the
 * README stay true: if a new rule catches one of these, the README has to change as well.
 */
describe("what the sums can't see", () => {
  const truth = receipt(
    [
      ["2", "Nasi goreng", "", "50.000"],
      ["1", "Es teh", "", "10.000"],
    ],
    { subtotal: "60.000", service: "3.000", tax: "6.300", total: "69.300" },
  );
  const [rice = EMPTY_LINE, tea = EMPTY_LINE] = truth.lines;

  it.each<[string, PrintedReceipt]>([
    ["a wrong name", { ...truth, lines: [{ ...rice, name: "Nasi gorengan" }, tea] }],
    [
      "a wrong quantity without a unit price",
      { ...truth, lines: [{ ...rice, quantity: "3" }, tea] },
    ],
    [
      "two amounts that are swapped",
      {
        ...truth,
        lines: [
          { ...rice, amount: "10.000" },
          { ...tea, amount: "50.000" },
        ],
      },
    ],
    ["tax and service charge that are swapped", { ...truth, service: "6.300", tax: "3.000" }],
    [
      "a missing item when the sums are calculated instead of read",
      { ...truth, lines: [rice], subtotal: "50.000", total: "59.300" },
    ],
  ])("%s", (_, wrong) => {
    expect(problemsOf(wrong)).toEqual([]);
  });

  it("a printed payment or number of items catches some of them", () => {
    const missingItem = { ...truth, lines: [rice], subtotal: "50.000", total: "59.300" };
    expect(problemsOf({ ...missingItem, paid: "69.300", change: "0" })).toHaveLength(1);
    expect(problemsOf({ ...missingItem, itemCount: "3" })).toHaveLength(1);
  });
});
