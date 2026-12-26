import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { currencyFor } from "@/core/money";
import { ModelError } from "@/reader/chat";
import type { Readings } from "@/reader/read";
import { Queue, type Read } from "@/server/queue";
import { Store } from "@/server/store";
import { receipt } from "./helpers";

const IDR = currencyFor("IDR");
const RIGHT = receipt([["1", "Kopi", "", "20.000"]], { total: "20.000" });
const WRONG = { ...RIGHT, total: "26.000" };

let store: Store;
beforeEach(() => {
  store = new Store(":memory:");
});
afterEach(() => store.close());

/** The content of the test photos says what the model reads. */
function add(content: string, name = content): number | null {
  const bytes = Buffer.from(content);
  return store.add(name, bytes, { jpeg: bytes, thumbnail: bytes, width: 1, height: 1 });
}

const readings: Record<string, Readings> = {
  right: [RIGHT],
  "right at second look": [WRONG, RIGHT],
  wrong: [WRONG, WRONG],
};
const read: Read = (photo) => {
  const found = readings[photo.toString()];
  return found ? Promise.resolve(found) : Promise.reject(new ModelError("busy", "It is busy."));
};

const states = () => store.list().map(({ name, state }) => [name, state]);

describe("Queue", () => {
  it("sorts the receipts into ready and review", async () => {
    ["right", "wrong", "right at second look", "unreadable"].forEach((name) => add(name));
    await new Queue(store, IDR, read).start();
    expect(states()).toEqual([
      ["right", "ready"],
      ["wrong", "review"],
      ["right at second look", "ready"],
      ["unreadable", "review"],
    ]);
    const [first, , third, last] = store.list();
    expect(first).toMatchObject({ printed: RIGHT, checkedBy: "sums", readings: [RIGHT] });
    expect(third).toMatchObject({ printed: RIGHT, readings: [WRONG, RIGHT] });
    expect(last).toMatchObject({ printed: null, checkedBy: null, failure: "It is busy." });
  });

  it("stops if all others would fail in the same way, and goes on later", async () => {
    ["right", "wrong"].forEach((name) => add(name));
    let isLimitReached = true;
    const queue = new Queue(store, IDR, (photo) =>
      isLimitReached
        ? Promise.reject(new ModelError("daily limit", "The daily limit is used up."))
        : read(photo),
    );
    await queue.start();
    expect(queue.stoppedBecause).toBe("The daily limit is used up.");
    expect(states()).toEqual([
      ["right", "waiting"],
      ["wrong", "waiting"],
    ]);

    isLimitReached = false;
    await queue.start();
    expect(queue.stoppedBecause).toBeNull();
    expect(states()).toEqual([
      ["right", "ready"],
      ["wrong", "review"],
    ]);
  });

  it("reads every photo once, even if it is started twice", async () => {
    ["right", "wrong"].forEach((name) => add(name));
    let calls = 0;
    const queue = new Queue(store, IDR, (photo) => {
      calls++;
      return read(photo);
    });
    await Promise.all([queue.start(), queue.start()]);
    expect(calls).toBe(2);
  });

  it("leaves the photos to a person without a key", async () => {
    add("right");
    await new Queue(store, IDR, null).start();
    expect(store.list()[0]).toMatchObject({ state: "review", printed: null });
    expect(store.list()[0]?.failure).toContain("no key");
  });

  it("doesn't overwrite what a person typed in the meantime", async () => {
    const id = add("wrong")!;
    await new Queue(store, IDR, (photo) => {
      store.save(id, RIGHT, true);
      return read(photo);
    }).start();
    expect(store.get(id)).toMatchObject({ printed: RIGHT, state: "ready", checkedBy: "person" });
  });
});

describe("Store", () => {
  it("adds the same file only once", () => {
    expect(add("right")).toBe(1);
    expect(add("right", "copy")).toBeNull();
    expect(store.list()).toHaveLength(1);
  });

  it("continues with receipts that were being read when the server stopped", () => {
    const id = add("right");
    expect(store.takeWaiting()).toBe(id);
    expect(store.takeWaiting()).toBeNull();
    store.putBack();
    expect(store.takeWaiting()).toBe(id);
  });

  it("removes a receipt with its photo", () => {
    const id = add("right")!;
    expect(store.photo(id)?.toString()).toBe("right");
    store.remove(id);
    expect([store.get(id), store.photo(id)]).toEqual([null, null]);
  });
});
