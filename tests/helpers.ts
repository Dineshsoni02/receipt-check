import { checkReceipt } from "@/core/check";
import { currencyFor } from "@/core/money";
import { EMPTY_RECEIPT, type PrintedLine, type PrintedReceipt } from "@/core/receipt";
import { describeProblem } from "@/core/words";

export const IDR = currencyFor("IDR");

/** A line as `[quantity, name, unit price, amount]`. */
type ShortLine = [quantity: string, name: string, unitPrice: string, amount: string];

export function receipt(
  lines: ShortLine[],
  below: Partial<Omit<PrintedReceipt, "lines">> = {},
): PrintedReceipt {
  return {
    ...EMPTY_RECEIPT,
    ...below,
    lines: lines.map(([quantity, name, unitPrice, amount]): PrintedLine => ({
      quantity,
      name,
      unitPrice,
      amount,
    })),
  };
}

/** Why a receipt isn't ready, in words. Empty when it is ready. */
export function problemsOf(printed: PrintedReceipt, currency = IDR): string[] {
  const verdict = checkReceipt(printed, currency);
  return verdict.problems.map((problem) => describeProblem(problem, verdict, currency));
}
