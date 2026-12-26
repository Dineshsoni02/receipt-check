import { checkReceipt, isQuantityConfirmed } from "./check";
import { type Amount, type Currency, plainAmount } from "./money";
import { formatQuantity, type Thousandths } from "./quantity";
import { type PrintedReceipt, SUMMARY_FIELDS } from "./receipt";

/** A receipt that is ready for the books. */
export interface Entry {
  id: number;
  photo: string;
  printed: PrintedReceipt;
  checkedBy: "sums" | "person";
}

type Cell = string | { number: string };

/** One row per receipt. */
export function receiptsCsv(entries: Entry[], currency: Currency): string {
  const head = [
    "receipt",
    "photo",
    "currency",
    ...SUMMARY_FIELDS.map((field) => (field === "service" ? "service_charge" : field)),
    "checked_by",
    "adds_up",
  ];
  const rows = entries.map(({ id, photo, printed, checkedBy }): Cell[] => {
    const { receipt, total, ready } = checkReceipt(printed, currency);
    const amounts = { ...receipt, total };
    return [
      { number: String(id) },
      photo,
      currency.code,
      ...SUMMARY_FIELDS.map((field) => money(amounts[field], currency)),
      checkedBy,
      ready ? "yes" : "no",
    ];
  });
  return csv([head, ...rows]);
}

/** One row per item. */
export function itemsCsv(entries: Entry[], currency: Currency): string {
  const head = [
    "receipt",
    "photo",
    "currency",
    "item",
    "quantity",
    "unit_price",
    "amount",
    "quantity_confirmed",
  ];
  const rows = entries.flatMap(({ id, photo, printed }) => {
    const verdict = checkReceipt(printed, currency);
    return verdict.receipt.lines.map((line, i): Cell[] => [
      { number: String(id) },
      photo,
      currency.code,
      line.name,
      quantity(line.quantity),
      money(line.unitPrice, currency),
      money(line.amount, currency),
      isQuantityConfirmed(verdict, i) ? "yes" : "no",
    ]);
  });
  return csv([head, ...rows]);
}

function money(amount: Amount | null, currency: Currency): Cell {
  return { number: amount === null ? "" : plainAmount(amount, currency) };
}

function quantity(value: Thousandths | null): Cell {
  return { number: value === null ? "" : formatQuantity(value) };
}

/** With a byte order mark, because Excel takes the text for another encoding without it. */
function csv(rows: Cell[][]): string {
  const lines = rows.map((row) => row.map(cell).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function cell(value: Cell): string {
  if (typeof value !== "string") return value.number;
  // Spreadsheets run a text that starts like a formula, and a receipt can say anything.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
