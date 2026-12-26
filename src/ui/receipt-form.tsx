"use client";

import { type KeyboardEvent, useState } from "react";
import { fieldsOf, isQuantityConfirmed, type Verdict } from "@/core/check";
import { marksOf } from "@/core/marks";
import type { Currency } from "@/core/money";
import {
  EMPTY_LINE,
  type Field,
  type PrintedLine,
  type PrintedReceipt,
  SUMMARY_FIELDS,
  type SummaryField,
} from "@/core/receipt";
import styles from "./receipt-form.module.css";

const LABELS: Record<SummaryField | "itemCount", string> = {
  subtotal: "Subtotal",
  discount: "Discount",
  service: "Service charge",
  tax: "Tax",
  rounding: "Rounding",
  total: "Total",
  paid: "Paid",
  change: "Change",
  itemCount: "Number of items",
};
const BELOW = [...SUMMARY_FIELDS, "itemCount"] as const;

const COLUMNS: { key: keyof PrintedLine; label: string }[] = [
  { key: "name", label: "Item" },
  { key: "quantity", label: "Quantity" },
  { key: "unitPrice", label: "Price" },
  { key: "amount", label: "Amount" },
];

interface Props {
  printed: PrintedReceipt;
  verdict: Verdict;
  currency: Currency;
  onChange: (printed: PrintedReceipt) => void;
}

/** The receipt as a form that is laid out like a receipt, with the failing sums marked in place. */
export function ReceiptForm({ printed, verdict, currency, onChange }: Props) {
  const marks = marksOf(verdict, currency);
  const [startField] = useState(() => [...marks.notes.keys()][0]);
  const suspectRows = rowsOfFailingSums(verdict, printed.lines.length);
  const unconfirmed = verdict.receipt.lines.filter(
    ({ amount }, i) => (amount ?? 0) > 0 && !isQuantityConfirmed(verdict, i),
  ).length;

  function changeLine(i: number, changes: Partial<PrintedLine>) {
    const lines = printed.lines.map((line, k) => (k === i ? { ...line, ...changes } : line));
    onChange({ ...printed, lines });
  }

  const input = (field: Field, label: string, value: string, onText: (text: string) => void) => (
    <input
      id={field}
      aria-label={label}
      aria-invalid={marks.suspects.has(field) || marks.notes.has(field)}
      aria-describedby={marks.notes.has(field) ? `${field}.note` : undefined}
      className={`${styles.input} number`}
      inputMode="decimal"
      autoComplete="off"
      autoFocus={field === startField}
      value={value}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => onText(event.target.value)}
    />
  );

  const note = (field: Field) =>
    marks.notes.has(field) && (
      <p id={`${field}.note`} className={styles.note}>
        {marks.notes.get(field)?.join(" ")}
      </p>
    );

  const check = (field: Field) =>
    marks.confirmed.has(field) && !marks.notes.has(field) ? (
      <span className={styles.check} title="A sum confirms this amount">
        ✓
      </span>
    ) : (
      <span />
    );

  return (
    <div onKeyDown={moveWithKeys}>
      <div className={`${styles.line} ${styles.heads}`} aria-hidden="true">
        {COLUMNS.map(({ key, label }) => (
          <span key={key} data-column={key}>
            {label}
          </span>
        ))}
      </div>
      <ol className={styles.lines}>
        {printed.lines.map((line, i) => (
          // The rows have no identity of their own, and all state is in the values.
          <li key={i} className={styles.row} data-suspect={suspectRows.has(i)}>
            <div className={styles.line}>
              {COLUMNS.map(({ key, label }) => (
                <div key={key} data-column={key} className={styles.cell}>
                  {key === "name" ? (
                    <input
                      aria-label={`Item in line ${i + 1}`}
                      className={styles.input}
                      autoComplete="off"
                      value={line.name}
                      onChange={(event) => changeLine(i, { name: event.target.value })}
                    />
                  ) : (
                    input(`lines.${i}.${key}`, `${label} in line ${i + 1}`, line[key], (text) =>
                      changeLine(i, { [key]: text }),
                    )
                  )}
                </div>
              ))}
              {check(`lines.${i}.amount`)}
              <button
                className={styles.remove}
                aria-label={`Remove line ${i + 1}`}
                title="Remove this line"
                onClick={() =>
                  onChange({ ...printed, lines: printed.lines.filter((_, k) => k !== i) })
                }
              >
                ×
              </button>
            </div>
            {note(`lines.${i}.amount`)}
            {note(`lines.${i}.quantity`)}
            {note(`lines.${i}.unitPrice`)}
          </li>
        ))}
      </ol>
      {printed.lines.length === 0 && note("lines.0.amount")}
      <button
        className={`quiet ${styles.add}`}
        onClick={() => onChange({ ...printed, lines: [...printed.lines, EMPTY_LINE] })}
      >
        Add a line
      </button>

      <div className={styles.summary}>
        {BELOW.map((field, i) => (
          <div
            key={field}
            className={styles.row}
            data-suspect={suspectRows.has(printed.lines.length + i)}
            data-total={field === "total"}
            data-empty={printed[field] === ""}
          >
            <div className={styles.sum}>
              <label htmlFor={field}>{LABELS[field]}</label>
              {input(field, LABELS[field], printed[field], (text) =>
                onChange({ ...printed, [field]: text }),
              )}
              {check(field)}
            </div>
            {note(field)}
          </div>
        ))}
      </div>

      {unconfirmed > 0 && (
        <p className={styles.unconfirmed}>
          No sum can confirm {unconfirmed === 1 ? "one quantity" : `${unconfirmed} quantities`}. If
          you need them, compare them with the photo.
        </p>
      )}
      <p className={styles.keys}>
        <kbd>Enter</kbd> next field · <kbd>Shift Enter</kbd> back · <kbd>↑</kbd> <kbd>↓</kbd> same
        column
      </p>
    </div>
  );
}

/** The rows from the first to the last number of each failing sum, for a continuous line. */
function rowsOfFailingSums({ sums, receipt }: Verdict, lineCount: number): Set<number> {
  const rows = new Set<number>();
  for (const sum of sums) {
    // The count goes over the quantities, so the amounts between them have nothing to do with it.
    if (sum.holds || sum.kind === "count") continue;
    const places = fieldsOf(sum, receipt).map((field) =>
      field.startsWith("lines.")
        ? Number(field.split(".")[1])
        : lineCount + BELOW.indexOf(field as SummaryField),
    );
    for (let row = Math.min(...places); row <= Math.max(...places); row++) rows.add(row);
  }
  return rows;
}

/** Enter goes through all fields, and the arrows stay in a column like in a spreadsheet. */
function moveWithKeys(event: KeyboardEvent<HTMLDivElement>) {
  const { target, key, shiftKey, ctrlKey, metaKey, altKey } = event;
  if (!(target instanceof HTMLInputElement) || ctrlKey || metaKey || altKey) return;
  const all = [...event.currentTarget.querySelectorAll("input")];
  const inColumn = all.filter((input) => columnOf(input) === columnOf(target));

  let next: HTMLInputElement | undefined;
  if (key === "Enter") next = all[all.indexOf(target) + (shiftKey ? -1 : 1)];
  else if (key === "ArrowDown") next = inColumn[inColumn.indexOf(target) + 1];
  else if (key === "ArrowUp") next = inColumn[inColumn.indexOf(target) - 1];
  else return;
  event.preventDefault();
  next?.focus();
}

/** The fields below the lines continue the column of the amounts. */
function columnOf(input: HTMLInputElement): string {
  return input.closest<HTMLElement>("[data-column]")?.dataset.column ?? "amount";
}
