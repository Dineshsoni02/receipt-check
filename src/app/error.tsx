"use client";

import styles from "./message.module.css";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className={styles.message}>
      <h1>Something went wrong</h1>
      <p>The receipts are saved. The server&apos;s window shows what happened.</p>
      <button className="button" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
