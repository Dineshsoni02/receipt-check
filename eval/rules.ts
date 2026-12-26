import { type Amount, parseAmount } from "@/core/money";
import { EMPTY_LINE, EMPTY_RECEIPT, type PrintedLine, type PrintedReceipt } from "@/core/receipt";
import { CORD_CURRENCY } from "./truth";

/** A line of text as eval/ocr/recognise.mjs saves it, from top to bottom. */
export interface OcrLine {
  text: string;
}

type Below = Exclude<keyof PrintedReceipt, "lines">;

/** What a row below the items is about. The first match wins, so "subtotal" is before "total". */
const KEYWORDS: [RegExp, Below][] = [
  [/change|kemba/i, "change"],
  [/\bitems?\b|qty/i, "itemCount"],
  [/s[uo][bur]\s*-?\s*t|net total/i, "subtotal"],
  [/disc|diskon/i, "discount"],
  [/ser[vu]|s[ruvc]{1,3}\s*ch/i, "service"],
  [/\btax|pb\s*[1i]|pajak|p\.?\s*rest|ppn/i, "tax"],
  [/rounding|bulat/i, "rounding"],
  [/t[o0]t[ar]|\bt[ao]?t?l\b/i, "total"],
  [/cash|tuna[it]|bayar|tender|card|kartu|debit|visa|master|pay|bca|edc|ovo|paid/i, "paid"],
];

/** Rows about these can't be items, because no item is printed after them. */
const AFTER_ITEMS: Below[] = ["itemCount", "subtotal", "service", "tax", "total"];

const AMOUNT = String.raw`(?:-\s*)?(?:Rp\.?\s*)?(?:\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{3,7}(?:[.,]\d{2})?|0)-?`;
/** One or two amounts at the end of a row, with at most two other characters behind them. */
const AMOUNTS_AT_END = new RegExp(
  String.raw`(?:^|[\s:@xX×])(?:@?(?<first>${AMOUNT})\s+)?@?(?<last>${AMOUNT})\s*[^\d\s]{0,2}$`,
  "i",
);

/**
 * Turns recognised text into a receipt with keywords and patterns, without a language model. The
 * rules were written while looking at the validation part.
 */
export function readWithRules(texts: OcrLine[]): PrintedReceipt {
  const rows = texts.map(({ text }) => tidy(text));
  const end = rows.findIndex((row) => AFTER_ITEMS.includes(topicOf(row) ?? "paid"));
  const below = end === -1 ? [] : rows.slice(end);
  const receipt = { ...EMPTY_RECEIPT, lines: itemsIn(end === -1 ? rows : rows.slice(0, end)) };

  for (const [i, row] of below.entries()) {
    const topic = topicOf(row);
    // Some tills print the amount in the next row.
    const amount = amountsAtEnd(row)?.last ?? (isNumbers(below[i + 1]) ? below[i + 1] : "") ?? "";
    if (topic === "itemCount") {
      receipt.itemCount ||= row.match(/\d+/)?.[0] ?? "";
      receipt.subtotal ||= amountsAtEnd(row)?.last ?? "";
    } else if (topic === "total" && receipt.total && amount) {
      // "Total", then the tax, then "Grand total".
      receipt.subtotal ||= receipt.total;
      receipt.total = amount;
    } else if (topic) {
      receipt[topic] ||= amount;
    }
  }
  return receipt;
}

function topicOf(row: string): Below | undefined {
  return KEYWORDS.find(([pattern]) => pattern.test(row))?.[1];
}

/** The name can be in the same row as the numbers, or in the row above or below. */
function itemsIn(rows: string[]): PrintedLine[] {
  const namesAbove = rows.findIndex(isNumbers) > 0;
  return rows.flatMap((row, i) => {
    const amounts = amountsAtEnd(row);
    if (!amounts) return [];
    const { first = "", last } = amounts;
    const name = isNumbers(row) ? (rows[namesAbove ? i - 1 : i + 1] ?? "") : amounts.before;
    const quantity = amounts.before.match(/^(\d{1,3})\s*[xX×]?(?!\d)|[xX×\s](\d{1,2})$/);
    return [
      {
        ...EMPTY_LINE,
        name: name.replace(/^\d{1,3}\s*[xX×]?\s*(?=[A-Z])|\s*[xX×\s]\d{1,2}$/, "").trim(),
        quantity: quantity?.[1] ?? quantity?.[2] ?? "",
        amount: last,
        ...(first && separated(first, last)),
      },
    ];
  });
}

/** The recognition often glues the quantity to the unit price: "14,500 4,500". */
function separated(first: string, amount: string): Partial<PrintedLine> {
  const quantity = first.charAt(0);
  const unitPrice = first.slice(1);
  const isGlued = Number(quantity) * (rupiah(unitPrice) ?? 0) === rupiah(amount);
  return isGlued && rupiah(amount) !== 0 ? { quantity, unitPrice } : { unitPrice: first };
}

function rupiah(text: string): Amount | null {
  return parseAmount(text, CORD_CURRENCY);
}

function amountsAtEnd(row: string): { before: string; first?: string; last: string } | null {
  const match = row.match(AMOUNTS_AT_END);
  const { first, last } = match?.groups ?? {};
  if (!match || !last) return null;
  return { before: row.slice(0, match.index).trim(), first, last };
}

function isNumbers(row: string | undefined): row is string {
  return row !== undefined && /\d{3}/.test(row) && !/[a-z]{2}/i.test(row.replace(/Rp/gi, ""));
}

/** Undoes typical slips of the recognition inside numbers, such as "20. 000" or "20:000". */
function tidy(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[·•]/g, "")
    .replace(/、/g, ",")
    .replace(/-?\d{1,2}(?:[.,]\d+)?\s*%/g, "")
    .replace(/(\d)\s*[.:]\s*(?=\d{3}(?!\d))/g, "$1.")
    .replace(/(\d)\s*,\s*(?=\d{3}(?!\d))/g, "$1,")
    .replace(/([a-z:]\s+\d{1,3}) (?=\d{3}$)/i, "$1.")
    .replace(/(Rp\.?\s*)O$/i, "$10")
    .trim();
}
