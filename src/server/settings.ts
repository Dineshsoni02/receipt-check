import { type Currency, currencyFor } from "@/core/money";
import type { Model } from "@/reader/chat";

const GEMINI = "https://generativelanguage.googleapis.com/v1beta/openai";
const DEFAULT_MODEL = "gemini-3.1-flash-lite";

export interface Settings {
  currency: Currency;
  /** Null without a key. Then nothing is sent anywhere, and photos are typed by hand. */
  model: Model | null;
  requestsPerMinute: number;
}

export function readSettings(env: Record<string, string | undefined> = process.env): Settings {
  const apiKey = env.GEMINI_API_KEY?.trim();
  const requestsPerMinute = Number(env.REQUESTS_PER_MINUTE || 14);
  if (!(requestsPerMinute > 0)) throw new Error("REQUESTS_PER_MINUTE has to be a number above 0.");
  return {
    currency: currencyFor(env.CURRENCY || "IDR"),
    model: apiKey
      ? {
          apiKey,
          baseUrl: env.MODEL_BASE_URL || GEMINI,
          name: env.MODEL_NAME || DEFAULT_MODEL,
        }
      : null,
    requestsPerMinute,
  };
}

export function modelName(env: Record<string, string | undefined> = process.env): string {
  return env.MODEL_NAME || DEFAULT_MODEL;
}
