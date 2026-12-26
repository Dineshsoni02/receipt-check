import { setTimeout as sleep } from "node:timers/promises";

/** A model behind an OpenAI-style chat API that accepts images and JSON schemas. */
export interface Model {
  apiKey: string;
  baseUrl: string;
  name: string;
}

export type Message =
  | { role: "system" | "assistant"; content: string }
  | { role: "user"; content: (TextPart | ImagePart)[] };

interface TextPart {
  type: "text";
  text: string;
}

interface ImagePart {
  type: "image_url";
  /** The address can hold the whole image: "data:image/jpeg;base64,...". */
  image_url: { url: string };
}

export interface ChatOptions {
  /** Is called before every request, also before another try. It can wait or throw. */
  beforeRequest?: () => Promise<void>;
  /** Is told how long every answer was, if the service says so. */
  onTokens?: (tokens: Tokens) => void;
  timeoutMs?: number;
  /** How long to wait before each further try, if the service doesn't say it. */
  waitsMs?: number[];
}

/** What services charge for. The output includes the model's hidden thinking. */
export interface Tokens {
  input: number;
  output: number;
}

interface Answer {
  choices?: { message?: { content?: unknown } }[];
  usage?: { prompt_tokens?: number; total_tokens?: number };
}

export type Failure = "key" | "daily limit" | "busy" | "answer" | "request";

export class ModelError extends Error {
  constructor(
    readonly failure: Failure,
    message: string,
  ) {
    super(message);
    this.name = "ModelError";
  }

  /** Whether the next request can work. The other failures come back until somebody does something. */
  get isPassing(): boolean {
    return this.failure === "busy" || this.failure === "answer";
  }
}

const WAITS_MS = [5_000, 20_000, 60_000];

const LONGEST_WAIT_MS = 120_000;

/** Free tiers sometimes hang for minutes, so a request needs a limit. */
const TIMEOUT_MS = 180_000;

/** Asks for an answer that fits the schema, and tries again if the service is busy. */
export async function askModel<T>(
  model: Model,
  messages: Message[],
  schema: { name: string; schema: object },
  parse: (text: string) => T,
  options: ChatOptions = {},
): Promise<T> {
  const { waitsMs = WAITS_MS, beforeRequest } = options;
  const body = JSON.stringify({
    model: model.name,
    messages,
    response_format: { type: "json_schema", json_schema: { ...schema, strict: true } },
  });

  for (let attempt = 0; ; attempt++) {
    await beforeRequest?.();
    try {
      const answer = await request(model, body, options.timeoutMs ?? TIMEOUT_MS);
      const { prompt_tokens: input, total_tokens: all } = answer.usage ?? {};
      if (input !== undefined && all !== undefined) {
        options.onTokens?.({ input, output: all - input });
      }
      return parsed(contentOf(answer), parse);
    } catch (error) {
      const wait = waitsMs[attempt];
      if (!(error instanceof ModelError) || !error.isPassing || wait === undefined) throw error;
      await sleep(error instanceof BusyError ? (error.retryAfterMs ?? wait) : wait);
    }
  }
}

class BusyError extends ModelError {
  constructor(
    message: string,
    readonly retryAfterMs?: number,
  ) {
    super("busy", message);
  }
}

function parsed<T>(text: string, parse: (text: string) => T): T {
  try {
    return parse(text);
  } catch {
    throw new ModelError("answer", "The model's answer doesn't have the expected form.");
  }
}

async function request(model: Model, body: string, timeoutMs: number): Promise<Answer> {
  const { response, text } = await send(model, body, timeoutMs);
  if (response.ok) return parsed(text, (json) => (JSON.parse(json) ?? {}) as Answer);

  const { status } = response;
  if (status === 429 && /per\s*day/i.test(text)) {
    throw new ModelError("daily limit", "The model's daily limit is used up.");
  }
  if (status === 429 || status >= 500) {
    throw new BusyError(`The model is busy (${status}).`, retryAfter(response, text));
  }
  // Gemini answers 400 for a wrong key.
  if (status === 401 || status === 403 || /api.?key/i.test(text)) {
    throw new ModelError("key", `The model's service doesn't accept the key (${status}).`);
  }
  const reason = reasonIn(text).replaceAll(model.apiKey, "(key)");
  throw new ModelError("request", `The model's service rejects the request (${status}). ${reason}`);
}

/** The service's own words, if it uses the usual form. Google puts them into a list. */
function reasonIn(text: string): string {
  try {
    const [body] = [JSON.parse(text)].flat() as { error?: { message?: unknown } }[];
    const message = body?.error?.message;
    return typeof message === "string" ? message.slice(0, 300) : "";
  } catch {
    return "";
  }
}

async function send(model: Model, body: string, timeoutMs: number) {
  try {
    const response = await fetch(`${model.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${model.apiKey}` },
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { response, text: await response.text() };
  } catch (error) {
    const isLate = error instanceof Error && error.name === "TimeoutError";
    throw new BusyError(
      isLate ? "The model didn't answer in time." : "The model can't be reached.",
    );
  }
}

function contentOf(answer: Answer): string {
  const content = answer.choices?.[0]?.message?.content;
  if (typeof content === "string" && content) return content;
  throw new ModelError("answer", "The model gave no answer.");
}

/** Google writes it into the body, as "retryDelay": "23s". */
function retryAfter(response: Response, text: string): number | undefined {
  const seconds =
    response.headers.get("retry-after") ?? text.match(/"retryDelay":\s*"([\d.]+)s"/)?.[1];
  if (!seconds || !(Number(seconds) >= 0)) return undefined;
  return Math.min(Number(seconds) * 1000, LONGEST_WAIT_MS);
}

/** Lets requests start at an even pace. Free tiers count them per minute. */
export function pace(perMinute: number): () => Promise<void> {
  const gap = 60_000 / perMinute;
  let next = 0;
  return async () => {
    const now = Date.now();
    const start = Math.max(now, next);
    next = start + gap;
    await sleep(start - now);
  };
}
