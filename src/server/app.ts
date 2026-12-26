import { join } from "node:path";
import { askModel, pace } from "@/reader/chat";
import { readReceipt } from "@/reader/read";
import { ANSWER_FORMAT, parseAnswer } from "@/reader/schema";
import { photoUrl } from "./photo";
import { Queue, type Read } from "./queue";
import { readSettings, type Settings } from "./settings";
import { Store } from "./store";

interface App {
  settings: Settings;
  store: Store;
  queue: Queue;
}

/** Next.js loads modules more than once, but there may only be one queue. */
const shared = globalThis as { receiptCheck?: App };

export function app(): App {
  return (shared.receiptCheck ??= createApp());
}

function createApp(): App {
  const settings = readSettings();
  const store = new Store(join(process.env.DATA_FOLDER || "data", "receipt-check.db"));
  return { settings, store, queue: new Queue(store, settings.currency, readerFrom(settings)) };
}

function readerFrom({ model, currency, requestsPerMinute }: Settings): Read | null {
  if (!model) return null;
  const beforeRequest = pace(requestsPerMinute);
  return (photo) =>
    readReceipt(photoUrl(photo), currency, (messages) =>
      askModel(model, messages, ANSWER_FORMAT, parseAnswer, { beforeRequest }),
    );
}
