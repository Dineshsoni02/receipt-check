import { describe, expect, it } from "vitest";
import { formatQuantity, parseQuantity } from "@/core/quantity";

describe("parseQuantity", () => {
  it.each([
    ["2", 2000],
    ["1X", 1000],
    ["x1", 1000],
    ["2 x", 2000],
    ["*4 Pcs", 4000],
    ["1Prs", 1000],
    ["170", 170_000],
    ["1.00", 1000],
    ["1.000", 1000],
    ["0,292X", 292],
    ["0,345 kg", 345],
    [".5", 500],
    ["48,540", 48_540],
    ["-1", -1000],
    ["0", 0],
  ])("reads %s as %d thousandths", (text, thousandths) => {
    expect(parseQuantity(text)).toBe(thousandths);
  });

  it.each(["", "x", "two", "1 2", "1.2.3", "1,2345"])("doesn't guess at %j", (text) => {
    expect(parseQuantity(text)).toBeNull();
  });
});

describe("formatQuantity", () => {
  it("drops decimals that aren't needed", () => {
    expect(formatQuantity(2000)).toBe("2");
    expect(formatQuantity(292)).toBe("0.292");
    expect(formatQuantity(1500)).toBe("1.5");
  });
});
