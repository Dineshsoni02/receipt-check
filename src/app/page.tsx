import { checkReceipt } from "@/core/check";
import { type Currency, formatAmount } from "@/core/money";
import { describeProblem } from "@/core/words";
import { app } from "@/server/app";
import { loadSamples } from "@/server/samples";
import type { StoredReceipt } from "@/server/store";
import { AutoRefresh } from "@/ui/auto-refresh";
import { DropArea } from "@/ui/drop-area";
import { type ListEntry, ReceiptList } from "@/ui/receipt-list";
import { addSamples, goOn } from "./actions";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { store, settings, queue } = app();
  const samples = await loadSamples();
  const receipts = store.list();
  const toRead = receipts.filter(({ state }) => state === "waiting" || state === "reading");
  const toReview = receipts.filter(({ state }) => state === "review");
  const ready = receipts.filter(({ state }) => state === "ready");
  const { model, currency } = settings;
  const hasSamples = receipts.some(({ isSample }) => isSample);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Receipt check</h1>
        <p className={styles.promise}>
          A receipt is ready if its sums confirm every amount. You only look at the others.
        </p>
      </header>

      <DropArea
        note={
          model
            ? `${model.name} reads them. The photos are sent to ${new URL(model.baseUrl).host}.`
            : "No key for a model is set, so nothing is sent. You can type the numbers yourself."
        }
      />

      {queue.stoppedBecause ? (
        <form action={goOn} className={styles.stopped} role="alert">
          <p>
            {queue.stoppedBecause} {count(toRead.length, "photo is", "photos are")} waiting.
          </p>
          <button className="button">Try again</button>
        </form>
      ) : (
        toRead.length > 0 && (
          <p className={styles.reading} role="status">
            Reading. {count(toRead.length, "photo", "photos")} to go.
            <AutoRefresh />
          </p>
        )
      )}

      {receipts.length === 0 ? (
        <form action={addSamples} className={styles.start}>
          <p>
            Nothing here yet. {samples.receipts.length} sample receipts show how it works. Their
            readings are saved, so this needs no key and sends nothing.
          </p>
          <button className="button main">Try the samples</button>
        </form>
      ) : (
        <div className={styles.lists}>
          <ReceiptList
            title="To review"
            entries={toReview.map((receipt) => entryOf(receipt, currency))}
            empty={toRead.length > 0 ? "Nothing so far." : "Nothing left to review."}
          />
          <ReceiptList
            title="Ready"
            entries={ready.map((receipt) => entryOf(receipt, currency))}
            empty="Nothing is ready yet."
          >
            <p className={styles.exports}>
              Export <a href="/export/receipts.csv">receipts.csv</a>
              <a href="/export/items.csv">items.csv</a>
            </p>
          </ReceiptList>
        </div>
      )}

      {receipts.length > 0 && (
        <footer className={styles.footer}>
          {hasSamples ? (
            <p>
              The samples are receipts from the CORD v2 data set. {samples.readBy} Nothing is sent
              for them.
            </p>
          ) : (
            <form action={addSamples}>
              <button className="quiet">Add {samples.receipts.length} sample receipts</button>
            </form>
          )}
        </footer>
      )}
    </main>
  );
}

function entryOf(receipt: StoredReceipt, currency: Currency): ListEntry {
  const { id, name, printed, failure, state } = receipt;
  const verdict = printed && checkReceipt(printed, currency);
  const [problem] = verdict?.problems ?? [];
  const isReady = state === "ready";
  return {
    id,
    name,
    total: verdict?.total ? formatAmount(verdict.total, currency) : "",
    isUrgent: !isReady,
    remark: isReady
      ? howChecked(receipt)
      : problem && verdict
        ? describeProblem(problem, verdict, currency)
        : (failure ?? "Everything adds up, but nobody has confirmed the changes."),
  };
}

function howChecked({ checkedBy, readings }: StoredReceipt): string {
  if (checkedBy === "person") return "Confirmed by you";
  return readings.length > 1 ? "Adds up after a second look" : "Adds up";
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
