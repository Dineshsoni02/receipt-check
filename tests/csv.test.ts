import { describe, expect, it } from "vitest";
import { type Entry, itemsCsv, receiptsCsv } from "@/core/csv";
import { currencyFor } from "@/core/money";
import { receipt } from "./helpers";

const IDR = currencyFor("IDR");

const entry = (printed: Entry["printed"], rest: Partial<Entry> = {}): Entry => ({
  id: 7,
  photo: "lunch.jpg",
  printed,
  checkedBy: "sums",
  ...rest,
});

const lunch = receipt(
  [
    ["2", "Es teh", "5.000", "10.000"],
    ["", "Promo", "", "-1.000"],
  ],
  { subtotal: "9.000", tax: "900", total: "9.900" },
);

const rowsOf = (csv: string) => csv.replace("\uFEFF", "").trimEnd().split("\r\n");

describe("receiptsCsv", () => {
  it("writes plain numbers and who checked them", () => {
    expect(rowsOf(receiptsCsv([entry(lunch)], IDR))).toEqual([
      "receipt,photo,currency,subtotal,discount,service_charge,tax,rounding,total,paid,change,checked_by,adds_up",
      "7,lunch.jpg,IDR,9000,,,900,,9900,,,sums,yes",
    ]);
  });

  it("says if a person confirmed numbers that don't add up", () => {
    const odd = entry({ ...lunch, total: "10.000" }, { checkedBy: "person" });
    expect(rowsOf(receiptsCsv([odd], IDR))[1]).toBe(
      "7,lunch.jpg,IDR,9000,,,900,,10000,,,person,no",
    );
  });
});

describe("itemsCsv", () => {
  it("writes one row per line and marks quantities that no sum confirms", () => {
    expect(rowsOf(itemsCsv([entry(lunch)], IDR)).slice(1)).toEqual([
      "7,lunch.jpg,IDR,Es teh,2,5000,10000,yes",
      "7,lunch.jpg,IDR,Promo,,,-1000,no",
    ]);
  });

  it("quotes names and doesn't let them become formulas", () => {
    const names = ['Teh "manis", dingin', "=1+1", "+62 811", "@SUM(A1)", "-Sedang"];
    const printed = receipt(names.map((name) => ["1", name, "", "1.000"]));
    const cells = rowsOf(itemsCsv([entry(printed)], IDR))
      .slice(1)
      .map((row) => row.slice("7,lunch.jpg,IDR,".length, -",1,,1000,no".length));
    expect(cells).toEqual([
      '"Teh ""manis"", dingin"',
      "'=1+1",
      "'+62 811",
      "'@SUM(A1)",
      "'-Sedang",
    ]);
  });
});
