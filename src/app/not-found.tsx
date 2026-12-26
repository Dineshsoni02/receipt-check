import Link from "next/link";
import styles from "./message.module.css";

export default function NotFound() {
  return (
    <main className={styles.message}>
      <h1>This receipt isn&apos;t here</h1>
      <p>It was deleted, or the address is wrong.</p>
      <Link href="/" className="button">
        All receipts
      </Link>
    </main>
  );
}
