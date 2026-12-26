import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./receipt-list.module.css";

export interface ListEntry {
  id: number;
  name: string;
  total: string;
  remark: string;
  isUrgent: boolean;
}

export function ReceiptList({
  title,
  entries,
  empty,
  children,
}: {
  title: string;
  entries: ListEntry[];
  empty: string;
  children?: ReactNode;
}) {
  return (
    <section aria-label={title}>
      <header className={styles.header}>
        <h2 className={styles.title}>
          {title} <span className={styles.count}>{entries.length}</span>
        </h2>
        {entries.length > 0 && children}
      </header>
      {entries.length === 0 ? (
        <p className={styles.empty}>{empty}</p>
      ) : (
        <ul>
          {entries.map(({ id, name, total, remark, isUrgent }) => (
            <li key={id}>
              <Link href={`/review/${id}`} className={styles.entry}>
                {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
                <img
                  src={`/photos/${id}?size=thumbnail`}
                  alt=""
                  className={styles.thumbnail}
                  loading="lazy"
                />
                <span className={styles.text}>
                  <span className={styles.name}>{name}</span>
                  <span className="number">{total}</span>
                  <span className={styles.remark} data-urgent={isUrgent}>
                    {remark}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
