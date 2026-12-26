import { describe, expect, it } from "vitest";
import { currencyFor, formatAmount, parseAmount, plainAmount } from "@/core/money";

const IDR = currencyFor("IDR");
const INR = currencyFor("INR");
const USD = currencyFor("USD");
const EUR = currencyFor("EUR");
const JPY = currencyFor("JPY");
const KWD = currencyFor("KWD");

describe("parseAmount", () => {
  it.each([
    ["12.500", 12_500],
    ["12,500", 12_500],
    ["12500", 12_500],
    ["12 500", 12_500],
    ["12\u00a0500", 12_500],
    ["2,352,460", 2_352_460],
    ["3.600.000", 3_600_000],
    ["2,352.460", 2_352_460],
    ["0", 0],
  ])("reads %s rupiah as %d", (text, rupiah) => {
    expect(parseAmount(text, IDR)).toBe(rupiah * 100);
  });

  it.each([
    ["58000.00", 5_800_000],
    ["58.000,00", 5_800_000],
    ["58,000.00", 5_800_000],
    ["58.000.00", 5_800_000],
    ["5272.73", 527_273],
    ["9,817.8", 981_780],
  ])("keeps the sen in %s", (text, sen) => {
    expect(parseAmount(text, IDR)).toBe(sen);
  });

  it.each([
    ["Rp 12.500", 1_250_000],
    ["Rp. 12.500", 1_250_000],
    ["Rp.12.500", 1_250_000],
    ["RP12.500", 1_250_000],
    ["12.500 IDR", 1_250_000],
    ["@12.500", 1_250_000],
    ["@ Rp 12.500", 1_250_000],
    ["*12.500", 1_250_000],
    ["[12,500]", 1_250_000],
    ["12, 500", 1_250_000],
    ["5.000,-", 500_000],
    ["40,000.", 4_000_000],
    ["１２，５００", 1_250_000],
  ])("ignores what is printed around the number in %s", (text, sen) => {
    expect(parseAmount(text, IDR)).toBe(sen);
  });

  it.each(["-9,545", "−9,545", "9,545-", "9,545 -", "(9,545)", "9,545)", "-Rp 9,545", "Rp -9,545"])(
    "reads %s as a negative amount",
    (text) => {
      expect(parseAmount(text, IDR)).toBe(-954_500);
    },
  );

  it.each([
    ["1,234.56", USD, 123_456],
    ["1.234,56", EUR, 123_456],
    ["12,50", EUR, 1_250],
    ["12.500", EUR, 1_250_000],
    [".65", USD, 65],
    ["$4.05", USD, 405],
    ["₹1,25,000.00", INR, 12_500_000],
    ["1'250.00", USD, 125_000],
    ["1,250", JPY, 1_250],
    ["1,250.00", JPY, 1_250],
    ["¥1,250", JPY, 1_250],
    ["12.500", KWD, 12_500],
    ["12,500", KWD, 12_500],
    ["1,250.500", KWD, 1_250_500],
  ])("reads %s with the decimals of its currency", (text, currency, units) => {
    expect(parseAmount(text, currency)).toBe(units);
  });

  it.each([
    "",
    "-",
    "abc",
    "12.5",
    "1.23.456",
    "1234.567",
    "0.500",
    "12O00",
    "10K",
    "10%",
    "1,2,3",
    "12.500 7.000",
    "12, 50",
    "12345678901234",
  ])("doesn't guess at %j", (text) => {
    expect(parseAmount(text, IDR)).toBeNull();
  });

  it("refuses an amount in another currency", () => {
    expect(parseAmount("$12.50", IDR)).toBeNull();
    expect(parseAmount("Rp 12.500", USD)).toBeNull();
  });

  it("never returns minus zero", () => {
    expect(Object.is(parseAmount("-0", IDR), 0)).toBe(true);
  });
});

describe("writing amounts", () => {
  it("shows decimals only where they are printed", () => {
    expect(formatAmount(4_550_000, IDR)).toBe("45,500");
    expect(formatAmount(527_273, IDR)).toBe("5,272.73");
    expect(formatAmount(-954_500, IDR)).toBe("-9,545");
    expect(formatAmount(123_456_789, USD)).toBe("1,234,567.89");
    expect(formatAmount(500, USD)).toBe("5.00");
    expect(formatAmount(1_250, JPY)).toBe("1,250");
    expect(formatAmount(1_250_500, KWD)).toBe("1,250.500");
  });

  it("writes plain numbers for other programs", () => {
    expect(plainAmount(235_246_000, IDR)).toBe("2352460");
    expect(plainAmount(-1_205, USD)).toBe("-12.05");
  });

  it("can read back everything it writes", () => {
    for (const currency of [IDR, INR, USD, EUR, JPY, KWD]) {
      for (const amount of [0, 1, 99, 100, 12_345, 999_999, 1_000_000, 987_654_321, -4_200]) {
        expect(parseAmount(formatAmount(amount, currency), currency)).toBe(amount);
        expect(parseAmount(plainAmount(amount, currency), currency)).toBe(amount);
      }
    }
  });
});

describe("currencyFor", () => {
  it("names the known currencies when it doesn't know one", () => {
    expect(() => currencyFor("XYZ")).toThrow(/Unknown currency "XYZ".*IDR/);
  });
});
