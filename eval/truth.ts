import { currencyFor, parseAmount } from "@/core/money";
import { EMPTY_RECEIPT, type PrintedLine, type PrintedReceipt } from "@/core/receipt";

/** All receipts in CORD are from Indonesia. */
export const CORD_CURRENCY = currencyFor("IDR");

type Text = string | string[] | undefined;

interface CordItem {
  nm?: Text;
  cnt?: Text;
  unitprice?: Text;
  discountprice?: Text;
  price?: Text;
  /** After the discounts. */
  itemsubtotal?: Text;
  sub?: CordItem | CordItem[];
}

type Group = Record<string, Text> | Record<string, Text>[];

/** The part of a CORD v2 label that is used here. */
export interface CordLabel {
  menu?: CordItem | CordItem[];
  void_menu?: CordItem | CordItem[];
  sub_total?: Group;
  total?: Group;
}

/**
 * Turns a CORD label into a receipt as the app would hold it after a perfect reading. The rules
 * are explained in eval/README.md.
 */
export function truthOf(label: CordLabel): PrintedReceipt {
  const sub = merge(label.sub_total);
  const total = merge(label.total);
  const paid = [total.cashprice, total.creditcardprice, total.emoneyprice]
    .flatMap(list)
    .map(amountIn);
  return {
    ...EMPTY_RECEIPT,
    lines: [...list(label.menu).flatMap(linesOf), ...list(label.void_menu).flatMap(linesOf)],
    subtotal: amountIn(sub.subtotal_price),
    discount: amountIn(sub.discount_price),
    service: [amountIn(sub.service_price), amountIn(sub.othersvc_price)]
      .filter(Boolean)
      .join(" + "),
    tax: amountIn(sub.tax_price),
    rounding: roundingIn([sub.etc, total.total_etc], total.total_price),
    total: amountIn(total.total_price),
    paid: paid.filter(Boolean).join(" + "),
    change: amountIn(total.changeprice),
    itemCount: first(total.menuqty_cnt) || first(total.menutype_cnt),
  };
}

/** The item, then its discount, then the extras that have a price of their own. */
function linesOf(item: CordItem): PrintedLine[] {
  const lines = [lineOf(item)];
  const discount = amountIn(item.discountprice);
  if (discount) {
    const amount = `-${discount.replace(/[-()]/g, "").trim()}`;
    lines.push({ name: "", quantity: "", unitPrice: "", amount });
  }
  return [
    ...lines,
    ...list(item.sub)
      .filter((extra) => amountIn(extra.price))
      .map(lineOf),
  ];
}

function lineOf(item: CordItem): PrintedLine {
  return {
    name: list(item.nm).join(" "),
    quantity: first(item.cnt),
    unitPrice: amountIn(item.unitprice),
    amount: amountIn(item.price ?? item.itemsubtotal),
  };
}

/** Labels contain words and brackets around some amounts, such as "Pb1 10% 7,000". */
function amountIn(text: Text): string {
  const amounts = first(text)
    .replace(/\d+\s*%/g, "")
    .match(/(-\s*)?(Rp\.?\s*)?\(?\s*\d[\d.,]*(?: \d{3})*\s*[-)]?/gi);
  return amounts?.at(-1)?.trim() ?? "";
}

/** CORD has no class for rounding. It is among the "others", which also hold unrelated amounts. */
function roundingIn(others: Text[], total: Text): string {
  const largest = (parseAmount(amountIn(total), CORD_CURRENCY) ?? 0) / 100;
  const small = (text: string) => {
    const amount = Math.abs(parseAmount(text, CORD_CURRENCY) ?? 0);
    return amount > 0 && amount <= largest;
  };
  return others.flatMap(list).map(amountIn).find(small) ?? "";
}

function first(text: Text): string {
  return list(text)[0] ?? "";
}

function merge(group: Group | undefined): Record<string, Text> {
  return Object.assign({}, ...list(group));
}

function list<T>(value: T | T[] | undefined): T[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}
