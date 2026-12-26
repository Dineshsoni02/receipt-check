import { describe, expect, it } from "vitest";
import { readWithRules } from "../eval/rules";
import { receipt } from "./helpers";

const read = (...rows: string[]) => readWithRules(rows.map((text) => ({ text })));

describe("readWithRules", () => {
  it("reads items, sums and payment by their words", () => {
    expect(
      read(
        "1NASI GORENG 25,000",
        "2 ES TEH 10,000",
        "SUBTTL 35,000",
        "SVC CHG 6% 2,100",
        "PB110% 3,710",
        "TOTAL 40,810",
        "CASH 50,000",
        "CHANGE 9,190",
      ),
    ).toEqual(
      receipt(
        [
          ["1", "NASI GORENG", "", "25,000"],
          ["2", "ES TEH", "", "10,000"],
        ],
        {
          subtotal: "35,000",
          service: "2,100",
          tax: "3,710",
          total: "40,810",
          paid: "50,000",
          change: "9,190",
        },
      ),
    );
  });

  it("finds names above and below the row with the numbers", () => {
    expect(read("Arem Arem", "2x @12.000 24.000", "Total 24.000").lines).toEqual(
      receipt([["2", "Arem Arem", "12.000", "24.000"]]).lines,
    );
    expect(read("2X 13,000 26,000", "Honey Mandarin", "TOTAL 26,000").lines).toEqual(
      receipt([["2", "Honey Mandarin", "13,000", "26,000"]]).lines,
    );
  });

  it("separates a quantity that was glued to the unit price", () => {
    expect(read("KOPI", "24,500 9,000", "TOTAL 9,000").lines).toEqual(
      receipt([["2", "KOPI", "4,500", "9,000"]]).lines,
    );
  });

  it("undoes slips inside numbers and finds an amount in the next row", () => {
    const { total, paid } = read("KOPI 20:000", "TOTAL", "20. 000", "CASH 50 .000");
    expect([total, paid]).toEqual(["20.000", "50.000"]);
  });

  it('takes the first "total" for the subtotal if a grand total follows', () => {
    const { subtotal, tax, total } = read("BASO 10.000", "TOTAL 10.000", "TAX 1.000", "GRAND TOTAL 11.000"); // prettier-ignore
    expect([subtotal, tax, total]).toEqual(["10.000", "1.000", "11.000"]);
  });

  it("gives an empty receipt for a photo without text", () => {
    expect(read()).toEqual(receipt([]));
  });
});
