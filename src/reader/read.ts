import { checkReceipt, type Problem, type Verdict } from "@/core/check";
import type { Currency } from "@/core/money";
import type { PrintedReceipt } from "@/core/receipt";
import { describeProblem } from "@/core/words";
import type { Message } from "./chat";
import { INSTRUCTIONS, secondLook } from "./instructions";

/** Sends the messages to the model and returns the receipt in its answer. */
export type Ask = (messages: Message[]) => Promise<PrintedReceipt>;

/**
 * Lets the model read a photo, and lets it look again if the numbers contradict each other. The
 * result has one or two readings, in this order.
 */
export async function readReceipt(
  photoUrl: string,
  currency: Currency,
  ask: Ask,
): Promise<PrintedReceipt[]> {
  const messages: Message[] = [
    { role: "system", content: INSTRUCTIONS },
    { role: "user", content: [{ type: "image_url", image_url: { url: photoUrl } }] },
  ];
  const first = await ask(messages);
  const verdict = checkReceipt(first, currency);
  const contradictions = verdict.problems.filter(isWorthAnotherLook);
  if (contradictions.length === 0) return [first];

  const sentences = contradictions.map((problem) => describeProblem(problem, verdict, currency));
  const second = await ask([
    ...messages,
    { role: "assistant", content: JSON.stringify(first) },
    { role: "user", content: [{ type: "text", text: secondLook(sentences) }] },
  ]);
  return [first, second];
}

/** A receipt that prints too little for a proof doesn't get better by looking at it again. */
function isWorthAnotherLook(problem: Problem): boolean {
  return problem.kind !== "unproven";
}

/** The second reading only counts if it has fewer problems than the first. */
export function chooseReading(
  readings: PrintedReceipt[],
  currency: Currency,
): { reading: PrintedReceipt; verdict: Verdict } | null {
  const checked = readings.map((reading) => ({
    reading,
    verdict: checkReceipt(reading, currency),
  }));
  return checked.reduce<(typeof checked)[number] | null>(
    (best, next) =>
      best === null || next.verdict.problems.length < best.verdict.problems.length ? next : best,
    null,
  );
}
