import { describe, expect, it } from "vitest";
import { checkReceipt } from "@/core/check";
import { ERROR_KINDS } from "../eval/errors";
import { seeded } from "../eval/random";
import { mistakesIn } from "../eval/right";
import { CORD_CURRENCY } from "../eval/truth";
import { receipt } from "./helpers";

/** Prints everything that an error can be put into. */
const truth = receipt(
  [
    ["2", "Nasi goreng", "25.000", "50.000"],
    ["1", "Es teh", "", "12.000"],
    ["3", "Kerupuk", "", "18.000"],
  ],
  {
    subtotal: "80.000",
    service: "4.000",
    tax: "8.400",
    total: "92.400",
    paid: "100.000",
    change: "7.600",
  },
);

describe("ERROR_KINDS", () => {
  it("starts from a receipt that is right", () => {
    expect(checkReceipt(truth, CORD_CURRENCY).ready).toBe(true);
    expect(mistakesIn(truth, truth)).toEqual([]);
  });

  it.each(ERROR_KINDS.map((kind) => [kind.name, kind] as const))("%s: does harm", (_, kind) => {
    const random = seeded(1);
    const readings = Array.from({ length: 200 }, () => kind.apply(truth, random)).filter(
      (reading) => reading !== null,
    );
    expect(readings.length).toBeGreaterThan(100);
    // A total that isn't a number any more can follow from the payment. That is never "ready".
    const harmless = readings.filter(
      (reading) =>
        mistakesIn(reading, truth).length === 0 && checkReceipt(reading, CORD_CURRENCY).ready,
    );
    expect(harmless).toEqual([]);
  });
});
