import { z } from "zod";
import type { PrintedReceipt } from "@/core/receipt";

const printed = (meaning: string) => z.string().trim().describe(meaning);

const line = z.strictObject({
  name: printed("The name of the item or discount."),
  quantity: printed("How many pieces."),
  unitPrice: printed("The price of one piece, only if the row prints it besides the amount."),
  amount: printed("The amount of the row. With a minus sign if it is taken off."),
});

/** What the model has to answer. The same schema checks the answer. */
export const printedReceipt: z.ZodType<PrintedReceipt> = z.strictObject({
  lines: z
    .array(line)
    .describe(
      "Every item from top to bottom. A paid extra under an item, or a discount under an item, is a line of its own.",
    ),
  subtotal: printed("The sum of the items before service charge and tax."),
  discount: printed(
    "A discount between the items and the total. Not one that is already among the lines. A voucher or promo below the total isn't a discount, but a payment.",
  ),
  service: printed("The service charge."),
  tax: printed("The tax, such as PB1, PPN, Pajak or VAT."),
  rounding: printed("The rounding, with its sign if it has one."),
  total: printed("The amount to pay."),
  paid: printed("What the customer gave: cash, card, a voucher, or an app such as GoPay or OVO."),
  change: printed("The money that the customer got back."),
  itemCount: printed("The number of items that the receipt states, not your own count."),
});

export const ANSWER_FORMAT = { name: "receipt", schema: jsonSchema() };

export function parseAnswer(text: string): PrintedReceipt {
  return printedReceipt.parse(JSON.parse(text));
}

function jsonSchema(): object {
  const schema = z.toJSONSchema(printedReceipt);
  // Some services refuse it.
  delete schema.$schema;
  return schema;
}
