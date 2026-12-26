import { describe, expect, it } from "vitest";
import { type CordLabel, truthOf } from "../eval/truth";
import { mistakesIn, similarity } from "../eval/right";
import { receipt } from "./helpers";

describe("truthOf", () => {
  it("copies the labels, also when a receipt has only one item", () => {
    const label: CordLabel = {
      menu: { nm: "Kopi Susu", cnt: "1", price: "23.000" },
      total: { total_price: "23.000", cashprice: "50.000", changeprice: "27.000" },
    };
    expect(truthOf(label)).toEqual(
      receipt([["1", "Kopi Susu", "", "23.000"]], {
        total: "23.000",
        paid: "50.000",
        change: "27.000",
      }),
    );
  });

  it("gives discounts and priced extras a line of their own", () => {
    const label: CordLabel = {
      menu: [
        {
          nm: ["Milk", "tea"],
          cnt: "2X",
          unitprice: "@12,000",
          price: "24,000",
          discountprice: "2,400-",
        },
        {
          nm: "Waffle",
          cnt: "1",
          price: "20,000",
          sub: [{ nm: "Ice", price: "1,000" }, { nm: "Warm" }],
        },
      ],
    };
    expect(truthOf(label).lines.map((line) => [line.name, line.amount])).toEqual([
      ["Milk tea", "24,000"],
      ["", "-2,400"],
      ["Waffle", "20,000"],
      ["Ice", "1,000"],
    ]);
  });

  it("takes the amount out of labels with other text in them", () => {
    const label = (tax_price: string): CordLabel => ({ sub_total: { tax_price } });
    expect(truthOf(label("Pb1 10% 7,000")).tax).toBe("7,000");
    expect(truthOf(label("Rp 5272.73")).tax).toBe("Rp 5272.73");
    expect(truthOf(label("Discount (0%)")).tax).toBe("");
  });

  it("only takes a small amount among the others for rounding", () => {
    const label: CordLabel = {
      sub_total: { etc: ["110,003", "-3"] },
      total: { total_price: "110,000" },
    };
    expect(truthOf(label).rounding).toBe("-3");
  });

  it("looks past zeros for the rounding", () => {
    const label: CordLabel = {
      sub_total: { etc: ["0", "0", "2"] },
      total: { total_price: "75,000" },
    };
    expect(truthOf(label).rounding).toBe("2");
  });

  it("takes the amount after a discount where no other is labelled", () => {
    const label: CordLabel = {
      menu: { nm: "BAG", unitprice: "@880", discountprice: "100%", itemsubtotal: "0" },
    };
    expect(truthOf(label).lines).toEqual(receipt([["", "BAG", "880", "0"]]).lines);
  });

  it("keeps two payments apart", () => {
    const label: CordLabel = { total: { cashprice: ["100,000", "100,000"], emoneyprice: "5,000" } };
    expect(truthOf(label).paid).toBe("100,000 + 100,000 + 5,000");
  });
});

describe("mistakesIn", () => {
  const truth = receipt(
    [
      ["2", "Nasi goreng", "25.000", "50.000"],
      ["", "Es teh", "", "10.000"],
      ["1", "Sambal", "", "0"],
    ],
    { subtotal: "60.000", tax: "6.000", total: "66.000" },
  );
  const [rice, tea] = truth.lines as [(typeof truth.lines)[0], (typeof truth.lines)[0]];

  it("accepts another number format, a missing quantity of one and missing free items", () => {
    const reading = {
      ...truth,
      lines: [rice, { ...tea, quantity: "1" }],
      subtotal: "60,000",
      total: "Rp 66,000",
      service: "0",
    };
    expect(mistakesIn(reading, truth)).toEqual([]);
  });

  it("names every part that is wrong", () => {
    const reading = { ...truth, lines: [tea, rice], tax: "", service: "6.000", total: "66.500" };
    expect(mistakesIn(reading, truth)).toEqual(["items", "service charge", "tax", "total"]);
    expect(mistakesIn({ ...truth, lines: [{ ...rice, quantity: "3" }, tea] }, truth)).toEqual([
      "quantity",
    ]);
    expect(mistakesIn({ ...truth, lines: [{ ...rice, unitPrice: "2.500" }, tea] }, truth)).toEqual([
      "unit price",
    ]);
  });

  it("wants a printed subtotal, and accepts the sum of the items where none is printed", () => {
    const unprinted = { ...truth, subtotal: "" };
    expect(mistakesIn(unprinted, truth)).toEqual(["subtotal"]);
    expect(mistakesIn(truth, unprinted)).toEqual([]);
    expect(mistakesIn({ ...truth, subtotal: "66.000" }, unprinted)).toEqual(["subtotal"]);
  });

  it("doesn't care where a discount is written", () => {
    const under = receipt(
      [
        ["1", "Cake", "", "50.000"],
        ["", "Promo", "", "-5.000"],
      ],
      { total: "45.000" },
    );
    const below = receipt([["1", "Cake", "", "50.000"]], { discount: "5.000", total: "45.000" });
    expect(mistakesIn(below, under)).toEqual([]);
    expect(mistakesIn({ ...under, discount: "5.000" }, below)).toEqual([]);
    expect(mistakesIn({ ...below, discount: "" }, under)).toEqual(["discount"]);
  });

  it("uses the payment where no total is printed", () => {
    const noTotal = receipt([["1", "Sabun", "", "30000"]], { paid: "50000", change: "20000" });
    expect(mistakesIn({ ...noTotal, total: "30.000", paid: "", change: "" }, noTotal)).toEqual([]);
  });
});

describe("similarity", () => {
  it("ignores case, spaces and punctuation", () => {
    expect(similarity("Nasi Goreng (L)", "NASI GORENG L")).toBe(1);
    expect(similarity("KOPI", "KAPI")).toBe(0.75);
    expect(similarity("", "KOPI")).toBe(0);
  });
});
