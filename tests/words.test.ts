import { describe, expect, it } from "vitest";
import { checkReceipt } from "@/core/check";
import { marksOf } from "@/core/marks";
import { currencyFor } from "@/core/money";
import type { PrintedReceipt } from "@/core/receipt";
import { describeChanges, describeProblem } from "@/core/words";
import { receipt } from "./helpers";

const IDR = currencyFor("IDR");

const lunch = receipt(
  [
    ["2", "Kroket", "12.000", "24.000"],
    ["1", "Teh", "", "6.000"],
  ],
  { subtotal: "30.000", tax: "3.000", total: "33.000", paid: "50.000", change: "17.000" },
);

const sentences = (printed: PrintedReceipt) => {
  const verdict = checkReceipt(printed, IDR);
  return verdict.problems.map((problem) => describeProblem(problem, verdict, IDR));
};

describe("describeProblem", () => {
  it("states the exact contradiction", () => {
    const [kroket, teh] = lunch.lines as [(typeof lunch.lines)[0], (typeof lunch.lines)[0]];
    expect(sentences(lunch)).toEqual([]);
    expect(sentences({ ...lunch, lines: [{ ...kroket, amount: "21.000" }, teh] })).toEqual([
      '"Kroket": 2 × 12,000 is 24,000, but its amount is 21,000.',
      "The items come to 27,000, but the subtotal is 30,000.",
    ]);
    expect(sentences({ ...lunch, tax: "8.000" })).toEqual([
      "Subtotal + tax comes to 38,000, but the total is 33,000.",
    ]);
    expect(sentences({ ...lunch, change: "11.000" })).toEqual([
      "Payment − change comes to 39,000, but the total is 33,000.",
    ]);
    expect(sentences({ ...lunch, itemCount: "4" })).toEqual([
      "The quantities add up to 3, but the receipt counts 4.",
    ]);
  });

  it("names what is missing, unreadable or can't be checked", () => {
    expect(sentences(receipt([]))).toEqual([
      "There are no items with an amount.",
      "There is no total.",
    ]);
    expect(sentences({ ...lunch, tax: "3.0OO" })).toContain("The tax isn't a number.");
    const included = receipt([["1", "Cake", "", "11.000"]], { tax: "1.000", total: "11.000" });
    expect(sentences(included)).toEqual(["The tax isn't part of any sum, so it can't be checked."]);
  });
});

describe("marksOf", () => {
  it("puts the sentence at the result and marks every number that can be the wrong one", () => {
    const marks = marksOf(checkReceipt({ ...lunch, subtotal: "36.000" }, IDR), IDR);
    expect([...marks.notes.keys()]).toEqual(["subtotal", "total"]);
    expect([...marks.suspects]).toEqual([
      "lines.0.amount",
      "lines.1.amount",
      "subtotal",
      "tax",
      "total",
    ]);
    expect([...marks.confirmed]).toEqual(["lines.0.amount", "change"]);
  });

  it("uses the payment where no total is printed", () => {
    const noTotal = { ...lunch, total: "", change: "11.000" };
    expect([...marksOf(checkReceipt(noTotal, IDR), IDR).notes.keys()]).toEqual(["paid"]);
  });
});

describe("describeChanges", () => {
  it("lists what the second look changed", () => {
    const [kroket] = lunch.lines as [(typeof lunch.lines)[0]];
    const second = {
      ...lunch,
      lines: [{ ...kroket, amount: "21.000" }, lunch.lines[1]!],
      paid: "",
    };
    expect(describeChanges(lunch, second)).toEqual([
      "amount in line 1 24.000 → 21.000",
      "payment 50.000 → empty",
    ]);
    expect(describeChanges(lunch, { ...lunch, lines: [kroket] })).toEqual([
      "number of lines 2 → 1",
    ]);
    expect(describeChanges(lunch, lunch)).toEqual([]);
  });
});
