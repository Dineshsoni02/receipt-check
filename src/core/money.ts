/** Money as a whole number of the currency's smallest unit, so that sums are exact. */
export type Amount = number;

export interface Currency {
  code: string;
  /** Digits after the decimal separator, from ISO 4217. */
  decimals: number;
  /** The smallest step that tills print. Differs from one unit where the cents are out of use. */
  step: Amount;
  /** How receipts write the currency next to an amount. */
  marks: string[];
  /** Grouped by lakh and crore: `1,25,000`. */
  lakhs?: boolean;
}

/**
 * ISO 4217 still gives the rupiah two decimals. Tills print whole rupiah, but a few print ".00" or
 * a tax such as "5272.73", so the sen is kept as the unit and one rupiah as the step.
 */
const CURRENCIES: Currency[] = [
  { code: "IDR", decimals: 2, step: 100, marks: ["Rp", "IDR"] },
  { code: "INR", decimals: 2, step: 1, marks: ["₹", "Rs", "INR"], lakhs: true },
  { code: "USD", decimals: 2, step: 1, marks: ["US$", "$", "USD"] },
  { code: "EUR", decimals: 2, step: 1, marks: ["€", "EUR"] },
  { code: "GBP", decimals: 2, step: 1, marks: ["£", "GBP"] },
  { code: "SGD", decimals: 2, step: 1, marks: ["S$", "$", "SGD"] },
  { code: "MYR", decimals: 2, step: 1, marks: ["RM", "MYR"] },
  { code: "JPY", decimals: 0, step: 1, marks: ["¥", "円", "JPY"] },
  { code: "KWD", decimals: 3, step: 1, marks: ["KD", "KWD"] },
];

export function currencyFor(code: string): Currency {
  const currency = CURRENCIES.find((c) => c.code === code.toUpperCase());
  if (!currency) {
    const known = CURRENCIES.map((c) => c.code).join(", ");
    throw new Error(`Unknown currency "${code}". Known: ${known}.`);
  }
  return currency;
}

/**
 * Reads an amount the way it is printed. `12.500` and `12,500` are both twelve thousand five
 * hundred, because three digits after the last separator can't be cents, except in currencies with
 * three decimals. Returns null for anything that isn't clearly an amount in this currency. That
 * includes other currency signs, so a dollar receipt isn't booked as rupiah.
 */
export function parseAmount(text: string, currency: Currency): Amount | null {
  const clean = text
    .normalize("NFKC")
    .replace(/[−–—]/g, "-")
    .replace(/’/g, "'")
    // Around an amount: "*46000" or "[58,000]". Inside it: "8, 181".
    .replace(/^[\s*[]+|[\s*\]]+$/g, "")
    .replace(/([.,]) (?=\d{3})/g, "$1")
    // "5.000,-" means five thousand and no cents. It isn't negative.
    .replace(/[.,]-+$/, "");
  const parts = clean.match(patternFor(currency))?.groups;
  if (!parts?.digits) return null;
  const units = parseDigits(parts.digits.replace(/[.,]$/, ""), currency);
  if (units === null || units === 0) return units;
  const negative = [parts.open, parts.before, parts.inside, parts.after, parts.close].some(
    (sign) => sign !== undefined && sign !== "+",
  );
  return negative ? -units : units;
}

const patterns = new Map<string, RegExp>();

/** Accounting notation counts as a minus sign: `(500)`, also when the photo cuts off one bracket. */
function patternFor(currency: Currency): RegExp {
  let pattern = patterns.get(currency.code);
  if (!pattern) {
    const marks = currency.marks.map((mark) => mark.replace(/\$/g, "\\$")).join("|");
    pattern = new RegExp(
      `^(?<open>\\()?\\s*(?<before>[-+])?\\s*@?\\s*(?:(?:${marks})\\.?)?\\s*(?<inside>[-+])?\\s*` +
        `(?<digits>[.,]?\\d[\\d., ']*?)\\s*(?<after>-)?\\s*(?:${marks})?\\s*(?<close>\\))?$`,
      "i",
    );
    patterns.set(currency.code, pattern);
  }
  return pattern;
}

/** More digits than this can't be a receipt, and sums of them could lose precision. */
const MOST_DIGITS = 13;

function parseDigits(digits: string, { decimals, lakhs }: Currency): number | null {
  const groups = digits.split(/[., ']/);
  const separators = digits.replace(/\d/g, "");
  if (groups.join("").length > MOST_DIGITS) return null;
  if (groups.length === 1 || !/[1-9]/.test(digits)) {
    return Number(groups.join("")) * 10 ** decimals;
  }

  const whole = groups.slice(0, -1);
  const tail = groups.at(-1) ?? "";
  if (hasDecimals(tail, separators, decimals)) {
    if (whole.length > 1 && !isGrouped(whole, lakhs)) return null;
    return Number(whole.join("") + tail.padEnd(decimals, "0").slice(0, decimals));
  }
  return isGrouped(groups, lakhs) ? Number(groups.join("")) * 10 ** decimals : null;
}

function hasDecimals(tail: string, separators: string, decimals: number): boolean {
  const last = separators.at(-1) ?? "";
  if (last === " " || last === "'") return false;
  const differsFromOthers = !separators.slice(0, -1).includes(last);
  if (decimals === 3) return tail.length === 3 && differsFromOthers;
  // Some tills print "1,250.00" in currencies without cents.
  if (decimals === 0) return tail === "00";
  // "9,817.8" is clear, but "12.5" could also be a cut-off "12.500".
  return tail.length === 2 || (tail.length === 1 && separators.length > 1 && differsFromOthers);
}

function isGrouped(groups: string[], lakhs = false): boolean {
  const grouped = groups.join(",");
  if (/^[1-9]\d{0,2}(,\d{3})+$/.test(grouped)) return true;
  return lakhs && /^[1-9]\d?(,\d{2})+,\d{3}$/.test(grouped);
}

/** For people: `45,500`, and `5,272.73` where there are decimals. */
export function formatAmount(amount: Amount, currency: Currency): string {
  const [whole = "", decimals] = plainAmount(amount, currency).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ",");
  return decimals ? `${grouped}.${decimals}` : grouped;
}

/** For other programs: `45500` or `5272.73`, without separators between thousands. */
export function plainAmount(amount: Amount, currency: Currency): string {
  const scale = 10 ** currency.decimals;
  const units = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  const whole = String(Math.trunc(units / scale));
  const rest = units % scale;
  if (rest === 0 && currency.step === scale) return sign + whole;
  return `${sign}${whole}.${String(rest).padStart(currency.decimals, "0")}`;
}
