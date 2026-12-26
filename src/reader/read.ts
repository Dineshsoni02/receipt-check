import { checkReceipt, type Problem, type Verdict } from "@/core/check";
import type { Currency } from "@/core/money";
import type { PrintedReceipt } from "@/core/receipt";
import { describeProblem } from "@/core/words";
import type { Message } from "./chat";
import { INSTRUCTIONS, secondLook } from "./instructions";

/** Sends the messages to the model and returns the receipt in its answer. */
export type Ask = (messages: Message[]) => Promise<PrintedReceipt>;

/** One look, or two if the numbers of the first one contradicted each other. */
export type Readings = [PrintedReceipt] | [PrintedReceipt, PrintedReceipt];

/** Lets the model read a photo, and lets it look again if its numbers contradict each other. */
export async function readReceipt(
  photoUrl: string,
  currency: Currency,
  ask: Ask,
): Promise<Readings> {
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
  [first, second]: Readings,
  currency: Currency,
): { reading: PrintedReceipt; verdict: Verdict } {
  const verdict = checkReceipt(first, currency);
  if (second) {
    const verdictOfSecond = checkReceipt(second, currency);
    if (verdictOfSecond.problems.length < verdict.problems.length) {
      return { reading: second, verdict: verdictOfSecond };
    }
  }
  return { reading: first, verdict };
}
