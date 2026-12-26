import { afterEach, describe, expect, it } from "vitest";
import { currencyFor } from "@/core/money";
import type { PrintedReceipt } from "@/core/receipt";
import {
  askModel,
  type ChatOptions,
  type Message,
  ModelError,
  pace,
  type Tokens,
} from "@/reader/chat";
import { chooseReading, readReceipt } from "@/reader/read";
import { ANSWER_FORMAT, parseAnswer } from "@/reader/schema";
import { receipt } from "./helpers";
import { type Reply, standIn } from "./stand-in";

const IDR = currencyFor("IDR");
const RIGHT = receipt(
  [
    ["1", "Nasi goreng", "", "25.000"],
    ["2", "Es teh", "", "10.000"],
  ],
  { subtotal: "35.000", tax: "3.500", total: "38.500" },
);
const WRONG: PrintedReceipt = { ...RIGHT, subtotal: "36.000" };

let close: (() => Promise<unknown>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

async function start(replies: Reply[]) {
  const service = await standIn(replies);
  close = service.close;
  const ask = (messages: Message[], options: ChatOptions = {}) =>
    askModel(service.model, messages, ANSWER_FORMAT, parseAnswer, {
      waitsMs: [1, 1],
      ...options,
    });
  return { ask, asked: service.asked };
}

const HELLO: Message[] = [{ role: "user", content: [{ type: "text", text: "Hello" }] }];
const good: Reply = { content: JSON.stringify(RIGHT) };

describe("askModel", () => {
  it("sends the key, the model and the schema, and returns the checked answer", async () => {
    const { ask, asked } = await start([good]);
    expect(await ask(HELLO)).toEqual(RIGHT);
    expect(asked).toEqual([
      {
        path: "/v1/chat/completions",
        authorization: "Bearer test-key",
        body: {
          model: "stand-in",
          messages: HELLO,
          response_format: {
            type: "json_schema",
            json_schema: { ...ANSWER_FORMAT, strict: true },
          },
        },
      },
    ]);
  });

  it("tells how many tokens an answer took, thinking included", async () => {
    const { ask } = await start([good]);
    const used: Tokens[] = [];
    await ask(HELLO, { onTokens: (tokens) => used.push(tokens) });
    expect(used).toEqual([{ input: 1200, output: 350 }]);
  });

  it.each<[string, Reply]>([
    ["a full minute", { status: 429, body: '{"quotaId":"GenerateRequestsPerMinute"}' }],
    ["a busy service", { status: 503, body: "overloaded" }],
    ["an answer that isn't JSON", { content: "Sorry, I can't read this." }],
    ["an answer without a field", { content: JSON.stringify({ lines: [] }) }],
    ["an empty answer", { content: "" }],
    ["a page instead of an answer", { body: "<html></html>" }],
    ["an answer without content", { body: "null" }],
    ["a lost connection", { delayMs: 5_000 }],
  ])("tries again after %s", async (_, reply) => {
    const { ask, asked } = await start([reply, good]);
    expect(await ask(HELLO, { timeoutMs: 300 })).toEqual(RIGHT);
    expect(asked).toHaveLength(2);
  });

  it("gives up after the last wait", async () => {
    const { ask, asked } = await start([{ status: 503 }, { status: 503 }, { status: 503 }, good]);
    await expect(ask(HELLO)).rejects.toMatchObject({ failure: "busy" });
    expect(asked).toHaveLength(3);
  });

  it.each<[string, Reply, string]>([
    [
      "the daily limit",
      { status: 429, body: '{"quotaId":"RequestsPerDay-FreeTier"}' },
      "daily limit",
    ],
    ["a wrong key", { status: 401, body: "Unauthorized" }, "key"],
    ["a wrong key at Google", { status: 400, body: "API key not valid." }, "key"],
    ["an unknown model", { status: 404, body: "not found" }, "request"],
  ])("doesn't try again after %s", async (_, reply, failure) => {
    const { ask, asked } = await start([reply, good]);
    const error = await ask(HELLO).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ModelError);
    expect(error).toMatchObject({ failure });
    expect(asked).toHaveLength(1);
  });

  it("passes the service's reason on, but never the key", async () => {
    const body = JSON.stringify([{ error: { message: "No such model for test-key." } }]);
    const { ask } = await start([{ status: 404, body }]);
    await expect(ask(HELLO)).rejects.toThrow("rejects the request (404). No such model for (key).");
  });

  it("waits as long as the service says", async () => {
    const { ask } = await start([{ status: 429, body: '{"retryDelay": "0.2s"}' }, good]);
    const started = performance.now();
    await ask(HELLO);
    expect(performance.now() - started).toBeGreaterThan(190);
  });

  it("asks for permission before every request, so that a limit also counts further tries", async () => {
    const { ask, asked } = await start([{ status: 503 }, good]);
    let left = 1;
    const beforeRequest = () =>
      left-- > 0 ? Promise.resolve() : Promise.reject(new Error("Limit reached"));
    await expect(ask(HELLO, { beforeRequest })).rejects.toThrow("Limit reached");
    expect(asked).toHaveLength(1);
  });
});

describe("pace", () => {
  it("spreads the requests evenly", async () => {
    const next = pace(1200);
    const started = performance.now();
    await Promise.all([next(), next(), next(), next()]);
    expect(performance.now() - started).toBeGreaterThan(140);
  });
});

describe("readReceipt", () => {
  const photo = "data:image/jpeg;base64,AAAA";

  it("asks once if everything adds up", async () => {
    const { ask, asked } = await start([good]);
    expect(await readReceipt(photo, IDR, ask)).toEqual([RIGHT]);
    expect(asked).toHaveLength(1);
  });

  it("shows the model the exact contradictions and the photo for a second look", async () => {
    const { ask, asked } = await start([{ content: JSON.stringify(WRONG) }, good]);
    expect(await readReceipt(photo, IDR, ask)).toEqual([WRONG, RIGHT]);

    const [, question, answer, contradiction] = asked[1]?.body.messages ?? [];
    expect(question?.content).toEqual([{ type: "image_url", image_url: { url: photo } }]);
    expect(answer?.role).toBe("assistant");
    expect(JSON.parse(answer?.content as string)).toEqual(WRONG);
    const text = JSON.stringify(contradiction?.content);
    expect(text).toContain("The items come to 35,000, but the subtotal is 36,000.");
    expect(text).toContain("Subtotal + tax comes to 39,500, but the total is 38,500.");
  });

  it("doesn't ask again if the receipt itself leaves something open", async () => {
    const included = receipt([["1", "Cake", "", "11.000"]], { tax: "1.000", total: "11.000" });
    const { ask, asked } = await start([{ content: JSON.stringify(included) }]);
    expect(await readReceipt(photo, IDR, ask)).toEqual([included]);
    expect(asked).toHaveLength(1);
  });
});

describe("chooseReading", () => {
  it("takes the second reading only if it has fewer problems", () => {
    const alsoWrong = { ...RIGHT, subtotal: "37.000" };
    expect(chooseReading([WRONG, RIGHT], IDR).reading).toBe(RIGHT);
    expect(chooseReading([WRONG, alsoWrong], IDR).reading).toBe(WRONG);
    expect(chooseReading([WRONG], IDR).verdict.ready).toBe(false);
  });
});
