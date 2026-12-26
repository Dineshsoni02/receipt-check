"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { readAgain, removeReceipt, saveReceipt } from "@/app/actions";
import { checkReceipt } from "@/core/check";
import { currencyFor } from "@/core/money";
import { EMPTY_LINE, EMPTY_RECEIPT, type PrintedReceipt } from "@/core/receipt";
import { describeChanges } from "@/core/words";
import type { StoredReceipt } from "@/server/store";
import { PhotoView } from "./photo-view";
import { ReceiptForm } from "./receipt-form";
import styles from "./review.module.css";
import { useInteractive } from "./use-interactive";

const SAVE_AFTER_MS = 600;
const NOT_SAVED = "It couldn't be saved. Is the server still running?";

interface Props {
  receipt: StoredReceipt;
  currencyCode: string;
  /** The next receipt that needs a person. */
  nextId: number | null;
  canReadAgain: boolean;
}

export function Review({ receipt, currencyCode, nextId, canReadAgain }: Props) {
  const { id, name, state, readings, failure } = receipt;
  const router = useRouter();
  const currency = currencyFor(currencyCode);
  const [printed, setPrinted] = useState(
    receipt.printed ?? { ...EMPTY_RECEIPT, lines: [EMPTY_LINE] },
  );
  // Stays true until the next receipt is there. What is typed early must not end up in this one.
  const [isBusy, setIsBusy] = useState(false);
  const isLocked = !useInteractive() || isBusy;
  const [error, setError] = useState("");
  const verdict = checkReceipt(printed, currency);
  const isUnread = receipt.printed === null && printed.lines.every(({ amount }) => !amount);

  const unsaved = useRef<PrintedReceipt | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  /** Saves the last change now. Nothing happens if there is none. */
  function saveDraft() {
    clearTimeout(timer.current);
    const draft = unsaved.current;
    unsaved.current = null;
    if (draft) saveReceipt(id, draft, false).catch(() => setError(NOT_SAVED));
  }

  function change(next: PrintedReceipt) {
    setPrinted(next);
    setError("");
    unsaved.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(saveDraft, SAVE_AFTER_MS);
  }

  /** Runs an action that ends the work on this receipt. */
  async function finish(action: () => Promise<number | null | void>) {
    if (isBusy) return;
    clearTimeout(timer.current);
    const draft = unsaved.current;
    unsaved.current = null;
    setIsBusy(true);
    setError("");
    try {
      const next = await action();
      router.push(next ? `/review/${next}` : "/");
    } catch {
      unsaved.current = draft;
      setError(NOT_SAVED);
      setIsBusy(false);
    }
  }

  const confirm = () => finish(() => saveReceipt(id, printed, true));

  function remove() {
    if (window.confirm(`Delete ${name} and its photo?`)) {
      void finish(() => removeReceipt(id).then(() => nextId));
    }
  }

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    // Keys that are held down would confirm the next receipt as well.
    if (verdict.confirmable && !event.repeat) void confirm();
  });
  const onLeave = useEffectEvent(saveDraft);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onShortcut(event);
    window.addEventListener("keydown", listener);
    return () => {
      window.removeEventListener("keydown", listener);
      onLeave();
    };
  }, []);

  const [first, second] = readings;
  const changes = first && second ? describeChanges(first, second) : [];

  return (
    <main className={styles.page}>
      <div className={styles.photo}>
        <PhotoView src={`/photos/${id}`} width={receipt.width} height={receipt.height} />
      </div>

      <div className={styles.side}>
        <header className={styles.header}>
          <Link href="/" className={styles.back}>
            All receipts
          </Link>
          <h1 className={styles.title}>{name}</h1>
          <p role="status" className={styles.status} data-urgent={!verdict.ready}>
            {isUnread ? (failure ?? "This photo hasn't been read yet.") : statusOf(verdict)}
          </p>
          {isUnread && failure && canReadAgain && (
            <button
              className="button"
              disabled={isLocked}
              onClick={() => void finish(() => readAgain(id).then(() => null))}
            >
              Read it again
            </button>
          )}
          {second && (
            <p className={styles.aside}>
              The model looked twice.{" "}
              {changes.length > 0
                ? `The second look changed: ${changes.join(", ")}.`
                : "The second look gave the same numbers."}
            </p>
          )}
        </header>

        <ReceiptForm
          printed={printed}
          verdict={verdict}
          currency={currency}
          isLocked={isLocked}
          onChange={change}
        />
        {!verdict.ready && verdict.confirmable && (
          <p className={styles.aside}>
            If the receipt really says this, confirm it anyway. The export then shows that it
            doesn&apos;t add up.
          </p>
        )}

        <footer className={styles.footer}>
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <button
            className="button main"
            disabled={!verdict.confirmable || isLocked}
            onClick={() => void confirm()}
          >
            {verdict.ready || !verdict.confirmable ? "Confirm" : "Confirm anyway"}
            <kbd>Ctrl ↵</kbd>
          </button>
          {nextId !== null && (
            <Link href={`/review/${nextId}`} className="button">
              {state === "review" ? "Skip" : "Next to review"}
            </Link>
          )}
          <button className={`quiet ${styles.delete}`} disabled={isLocked} onClick={remove}>
            Delete
          </button>
        </footer>
      </div>
    </main>
  );
}

function statusOf({ problems, ready }: ReturnType<typeof checkReceipt>): string {
  if (ready) return "Everything adds up.";
  const wrong = problems.filter(({ kind }) => kind === "sum").length;
  if (wrong === 0) return "Something is missing for the sums.";
  return wrong === 1 ? "1 sum doesn't add up." : `${wrong} sums don't add up.`;
}
