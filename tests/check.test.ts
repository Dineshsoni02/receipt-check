import { describe, expect, it } from "vitest";
import { checkReceipt, fieldsOf } from "@/core/check";
import { currencyFor } from "@/core/money";
import { EMPTY_RECEIPT, type PrintedReceipt } from "@/core/receipt";
import { IDR, problemsOf, receipt } from "./helpers";

const LUNCH = receipt(
  [
    ["2", "Nasi goreng", "25.000", "50.000"],
    ["1", "Es teh", "", "10.000"],
  ],
  { subtotal: "60.000", service: "3.000", tax: "6.300", total: "69.300" },
);

describe("a receipt that adds up", () => {
  it("is ready when every amount is part of a sum", () => {
    const { ready, sums, total } = checkReceipt(LUNCH, IDR);
    expect(ready).toBe(true);
    expect(total).toBe(6_930_000);
    expect(sums.map((sum) => sum.kind)).toEqual(["line", "items", "total"]);
  });

  it("doesn't need a subtotal", () => {
    expect(problemsOf({ ...LUNCH, subtotal: "" })).toEqual([]);
  });

  it("mixes number formats, as some tills do", () => {
    expect(problemsOf({ ...LUNCH, subtotal: "60,000", total: "69,300.00" })).toEqual([]);
  });

  it("may be one rupiah off, because tills round every price", () => {
    const rounded = receipt([["1", "Bento", "", "13,636"]], { tax: "1,363", total: "15,000" });
    expect(problemsOf(rounded)).toEqual([]);
    expect(problemsOf({ ...rounded, total: "15,001" })).toHaveLength(1);
  });
});

describe("a contradiction", () => {
  it("between quantity, unit price and amount names the line", () => {
    const wrong = receipt([["2", "Kroket", "12.000", "21.000"]], { total: "21.000" });
    expect(problemsOf(wrong)).toEqual([
      '"Kroket": 2 × 12,000 is 24,000, but its amount is 21,000.',
    ]);
  });

  it("between items and subtotal gives both numbers", () => {
    expect(problemsOf({ ...LUNCH, subtotal: "66.000", total: "75.300" })).toEqual([
      "The items come to 60,000, but the subtotal is 66,000.",
    ]);
  });

  it("between subtotal and total names everything in the sum", () => {
    expect(problemsOf({ ...LUNCH, total: "68.300" })).toEqual([
      "Subtotal + service charge + tax comes to 69,300, but the total is 68,300.",
    ]);
  });

  it("points to all fields that could be wrong", () => {
    const { receipt: numbers, sums } = checkReceipt({ ...LUNCH, subtotal: "66.000" }, IDR);
    const items = sums.find((sum) => sum.kind === "items");
    expect(items && fieldsOf(items, numbers)).toEqual([
      "lines.0.amount",
      "lines.1.amount",
      "subtotal",
    ]);
  });
});

describe("the ways tills print a discount", () => {
  it("under its item", () => {
    const lines = receipt(
      [
        ["3", "Talam", "6500", "19,500"],
        ["", "Promo", "", "-7,800"],
      ],
      { subtotal: "11,700", total: "11,700" },
    );
    expect(problemsOf(lines)).toEqual([]);
  });

  it("after the subtotal, with or without a minus sign", () => {
    const after = receipt([["1", "Cake", "", "50,000"]], { subtotal: "50,000", total: "45,000" });
    expect(problemsOf({ ...after, discount: "-5,000" })).toEqual([]);
    expect(problemsOf({ ...after, discount: "5,000" })).toEqual([]);
  });

  it("before the subtotal", () => {
    const before = receipt([["1", "Cake", "", "50,000"]], {
      discount: "5,000",
      subtotal: "45,000",
      tax: "4,500",
      total: "49,500",
    });
    expect(problemsOf(before)).toEqual([]);
  });

  it("twice, although it only counts once", () => {
    const twice = receipt(
      [
        ["4", "Choco Devil", "", "63,636"],
        ["", "Club Card", "", "-9,545"],
      ],
      { subtotal: "63,636", discount: "-9,545", tax: "5,409", total: "59,500" },
    );
    expect(problemsOf(twice)).toEqual([]);
    expect(problemsOf({ ...twice, discount: "-9,445" })).not.toEqual([]);
  });
});

describe("the ways tills print a tax", () => {
  it("prices with tax above a subtotal without it", () => {
    const net = receipt([["1", "Le Mineral", "", "8,000"]], {
      subtotal: "7,273",
      tax: "727",
      total: "8,000",
    });
    expect(problemsOf(net)).toEqual([]);
  });

  it("an included tax can't be checked, so a person has to look", () => {
    const included = receipt([["2", "Cheese Tart", "", "58000.00"]], {
      subtotal: "58000.00",
      tax: "5272.73",
      total: "58000.00",
    });
    expect(problemsOf(included)).toEqual([
      "The tax isn't part of any sum, so it can't be checked.",
    ]);
  });
});

describe("rounding", () => {
  const rounded = receipt([["1", "Pasta", "", "69.000"]], {
    service: "3.795",
    tax: "7.280",
    rounding: "+25",
    total: "80.100",
  });

  it("counts, also when its sign isn't printed", () => {
    expect(problemsOf(rounded)).toEqual([]);
    const down = { ...rounded, tax: "7.330" };
    expect(problemsOf({ ...down, rounding: "-25" })).toEqual([]);
    expect(problemsOf({ ...down, rounding: "25" })).toEqual([]);
  });

  it("can't be added when the receipt says that it was taken off", () => {
    expect(problemsOf({ ...rounded, rounding: "-25" })).not.toEqual([]);
  });

  it("can't explain a difference of more than one percent", () => {
    expect(problemsOf({ ...rounded, tax: "5.305", rounding: "2.000" })).toEqual([
      "Items + service charge + tax comes to 78,100, but the total is 80,100.",
      "The rounding isn't part of any sum, so it can't be checked.",
    ]);
  });

  it("can come after the total", () => {
    const change = receipt([["1", "Rice", "", "8,250"]], {
      total: "8,250",
      paid: "10,000",
      change: "1,800",
      rounding: "50",
    });
    expect(problemsOf(change)).toEqual([]);
  });
});

describe("the payment", () => {
  const paid = { ...LUNCH, paid: "100.000", change: "30.700" };

  it("confirms the total together with the change", () => {
    expect(checkReceipt(paid, IDR).sums.at(-1)).toMatchObject({ kind: "paid", holds: true });
  });

  it("contradicts a wrong total, even if everything else fits", () => {
    const calculated = receipt([["1", "Nasi goreng", "", "50.000"]], {
      total: "50.000",
      paid: "100.000",
      change: "30.700",
    });
    expect(problemsOf(calculated)).toEqual([
      "Payment − change comes to 69,300, but the total is 50,000.",
    ]);
  });

  it("contradicts a total that equals the payment although there was change", () => {
    // A model took the cash for the total and the change for a rounding, so all other sums fit.
    const cashAsTotal = receipt(
      [
        ["1", "Baso tahu", "43,181", "43,181"],
        ["1", "Es jeruk", "13,000", "13,000"],
      ],
      {
        subtotal: "56,181",
        tax: "5,618",
        rounding: "201",
        total: "62,000",
        paid: "62,000",
        change: "201",
      },
    );
    expect(problemsOf(cashAsTotal)).toEqual([
      "Payment − change comes to 61,799, but the total is 62,000.",
    ]);
  });

  it("can be printed without an amount", () => {
    expect(problemsOf({ ...LUNCH, paid: "GO-PAY" })).toEqual([]);
    expect(problemsOf({ ...LUNCH, paid: "GO-PAY 5O.000" })).toEqual([
      "The payment isn't a number.",
    ]);
  });

  it("doesn't contradict anything without a line for the change", () => {
    expect(problemsOf({ ...LUNCH, paid: "100.000" })).toEqual([]);
    expect(problemsOf({ ...LUNCH, paid: "50.000" })).toEqual([]);
  });

  it("can consist of two amounts", () => {
    expect(problemsOf({ ...LUNCH, paid: "50.000 + 20.000", change: "700" })).toEqual([]);
  });

  it("stands in for a total that isn't printed", () => {
    const noTotal = receipt([["1", "Sabun", "", "30000"]], { paid: "50000", change: "20000" });
    expect(checkReceipt(noTotal, IDR)).toMatchObject({ ready: true, total: 3_000_000 });
    expect(problemsOf({ ...noTotal, change: "10000" })).toEqual([
      "The items come to 30,000, but payment − change is 40,000.",
    ]);
  });
});

describe("the printed number of items", () => {
  const counted = receipt(
    [
      ["2", "Teh", "", "20.000"],
      ["1", "Large box", "", "0"],
    ],
    { total: "20.000", itemCount: "3" },
  );

  it("confirms the quantities", () => {
    expect(problemsOf(counted)).toEqual([]);
    expect(problemsOf({ ...counted, itemCount: "4 ITEMS" })).toEqual([
      "The quantities add up to 3, but the receipt counts 4.",
    ]);
  });

  it("may leave out rows that are free or have no quantity", () => {
    expect(problemsOf({ ...counted, itemCount: "2" })).toEqual([]);
    const topping = receipt(
      [
        ["1", "Milk tea", "", "24,000"],
        ["", "Pearls", "", "4,000"],
      ],
      { total: "28,000", itemCount: "1" },
    );
    expect(problemsOf(topping)).toEqual([]);
  });
});

describe("a reading that proves nothing", () => {
  it.each<[string, PrintedReceipt, string[]]>([
    ["is empty", EMPTY_RECEIPT, ["There are no items with an amount.", "There is no total."]],
    ["has no items", { ...EMPTY_RECEIPT, total: "20.000" }, ["There are no items with an amount."]],
    ["has no total", receipt([["1", "Teh", "", "5.000"]]), ["There is no total."]],
  ])("%s", (_, printed, problems) => {
    expect(problemsOf(printed)).toEqual(expect.arrayContaining(problems));
  });

  it("is all zeros, although zeros add up", () => {
    const zeros = receipt([["1", "Teh", "0", "0"]], { subtotal: "0", total: "0" });
    expect(checkReceipt(zeros, IDR).ready).toBe(false);
  });

  it("has an amount that isn't a number", () => {
    expect(problemsOf({ ...LUNCH, tax: "6.3O0" })).toContain("The tax isn't a number.");
    const noAmount = receipt([["1", "Teh", "", "5.0"]], { total: "5.000" });
    expect(problemsOf(noAmount)).toContain("The amount in line 1 isn't a number.");
  });
});

describe("other currencies", () => {
  it("adds up cents exactly", () => {
    const usd = currencyFor("USD");
    const coffee = receipt(
      [
        ["3", "Coffee", "3.10", "9.30"],
        ["1", "Bagel", "", "2.20"],
      ],
      { subtotal: "11.50", tax: "0.95", total: "12.45" },
    );
    expect(problemsOf(coffee, usd)).toEqual([]);
    expect(problemsOf({ ...coffee, total: "12.47" }, usd)).toEqual([
      "Subtotal + tax comes to 12.45, but the total is 12.47.",
    ]);
  });
});
