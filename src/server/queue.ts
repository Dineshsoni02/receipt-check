import type { Currency } from "@/core/money";
import { ModelError } from "@/reader/chat";
import { chooseReading, type Readings } from "@/reader/read";
import type { Store } from "./store";

export type Read = (photo: Buffer) => Promise<Readings>;

/** Reads the waiting receipts one after the other, outside of any request. */
export class Queue {
  private isRunning = false;
  /** Why no further receipt is read. */
  stoppedBecause: string | null = null;

  constructor(
    private readonly store: Store,
    private readonly currency: Currency,
    private readonly read: Read | null,
  ) {}

  /** Has no effect while the queue is running. The result is only of interest to tests. */
  async start(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;
    this.stoppedBecause = null;
    try {
      for (;;) {
        const id = this.store.takeWaiting();
        if (id === null) return;
        const goesOn = await this.readOne(id);
        if (!goesOn) return;
      }
    } finally {
      this.isRunning = false;
    }
  }

  private async readOne(id: number): Promise<boolean> {
    const photo = this.store.photo(id);
    if (!photo) return true;
    if (!this.read) {
      this.store.setFailed(id, "It wasn't read, because there is no key for a model.");
      return true;
    }
    try {
      const readings = await this.read(photo);
      const { reading, verdict } = chooseReading(readings, this.currency);
      this.store.setRead(id, { readings, printed: reading, isReady: verdict.ready });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (error instanceof ModelError && !["busy", "answer"].includes(error.failure)) {
        // All others would fail in the same way.
        this.store.putBack(id);
        this.stoppedBecause = message;
        return false;
      }
      this.store.setFailed(id, message);
    }
    return true;
  }
}
