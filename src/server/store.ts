import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import type { PrintedReceipt } from "@/core/receipt";
import type { Readings } from "@/reader/read";
import type { Photo } from "./photo";

export type State = "waiting" | "reading" | "review" | "ready";

export interface StoredReceipt {
  id: number;
  /** The name of the photo's file. */
  name: string;
  state: State;
  /** What the model answered. Empty if it never read the photo. */
  readings: Readings | [];
  /** The values as they are now, after the choice between two readings and any corrections. */
  printed: PrintedReceipt | null;
  checkedBy: "sums" | "person" | null;
  /** Why the model couldn't read the photo. */
  failure: string | null;
  isSample: boolean;
  width: number;
  height: number;
}

/** What the model found, and whether the sums confirm it. */
export interface Result {
  readings: Readings;
  printed: PrintedReceipt;
  isReady: boolean;
}

interface Row extends Omit<StoredReceipt, "readings" | "printed" | "isSample"> {
  readings: string;
  printed: string | null;
  isSample: 0 | 1;
}

const TABLE = `
  CREATE TABLE IF NOT EXISTS receipts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    fingerprint TEXT NOT NULL UNIQUE,
    photo BLOB NOT NULL,
    thumbnail BLOB NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('waiting', 'reading', 'review', 'ready')),
    readings TEXT NOT NULL DEFAULT '[]',
    printed TEXT,
    checkedBy TEXT CHECK (checkedBy IN ('sums', 'person')),
    failure TEXT,
    isSample INTEGER NOT NULL DEFAULT 0
  ) STRICT`;

const COLUMNS = "id, name, width, height, state, readings, printed, checkedBy, failure, isSample";

/** All receipts in one SQLite file, photos included, so that a backup is one file as well. */
export class Store {
  private readonly db: Database.Database;

  constructor(file: string) {
    if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
    this.db = new Database(file);
    this.db.pragma("journal_mode = WAL");
    this.db.exec(TABLE);
  }

  /** Returns null if the same file was added before. */
  add(name: string, original: Uint8Array, photo: Photo): number | null {
    const fingerprint = createHash("sha256").update(original).digest("hex");
    const { changes, lastInsertRowid } = this.db
      .prepare(
        `INSERT INTO receipts (name, fingerprint, photo, thumbnail, width, height, state)
         VALUES (?, ?, ?, ?, ?, ?, 'waiting') ON CONFLICT (fingerprint) DO NOTHING`,
      )
      .run(name, fingerprint, photo.jpeg, photo.thumbnail, photo.width, photo.height);
    return changes === 1 ? Number(lastInsertRowid) : null;
  }

  /** Adds a photo together with its reading, so that it never goes to a model. */
  addSample(name: string, original: Uint8Array, photo: Photo, result: Result): void {
    this.db.transaction(() => {
      const id = this.add(name, original, photo);
      if (id === null) return;
      this.db.prepare("UPDATE receipts SET state = 'reading', isSample = 1 WHERE id = ?").run(id);
      this.setRead(id, result);
    })();
  }

  list(): StoredReceipt[] {
    const rows = this.db.prepare<[], Row>(`SELECT ${COLUMNS} FROM receipts ORDER BY id`).all();
    return rows.map(fromRow);
  }

  get(id: number): StoredReceipt | null {
    const row = this.db.prepare<[number], Row>(`SELECT ${COLUMNS} FROM receipts WHERE id = ?`);
    const found = row.get(id);
    return found ? fromRow(found) : null;
  }

  photo(id: number, size: "photo" | "thumbnail" = "photo"): Buffer | null {
    const row = this.db.prepare<[number], { bytes: Buffer }>(
      `SELECT ${size} AS bytes FROM receipts WHERE id = ?`,
    );
    return row.get(id)?.bytes ?? null;
  }

  /** The next receipt for the model. It counts as being read from now on. */
  takeWaiting(): number | null {
    const row = this.db
      .prepare<[], { id: number }>(
        `UPDATE receipts SET state = 'reading'
         WHERE id = (SELECT id FROM receipts WHERE state = 'waiting' ORDER BY id LIMIT 1)
         RETURNING id`,
      )
      .get();
    return row?.id ?? null;
  }

  /** Keeps the model's result, unless a person was faster or removed the receipt. */
  setRead(id: number, { readings, printed, isReady }: Result): void {
    this.db
      .prepare(
        `UPDATE receipts SET readings = ?, printed = ?, state = ?, checkedBy = ?, failure = NULL
         WHERE id = ? AND state = 'reading'`,
      )
      .run(
        JSON.stringify(readings),
        JSON.stringify(printed),
        isReady ? "ready" : "review",
        isReady ? "sums" : null,
        id,
      );
  }

  setFailed(id: number, failure: string): void {
    this.db
      .prepare(
        "UPDATE receipts SET state = 'review', failure = ? WHERE id = ? AND state = 'reading'",
      )
      .run(failure, id);
  }

  /** Without an id: everything that was being read when the server stopped. */
  putBack(id?: number): void {
    this.db
      .prepare(
        "UPDATE receipts SET state = 'waiting' WHERE state = 'reading' AND id = ifnull(?, id)",
      )
      .run(id ?? null);
  }

  readAgain(id: number): void {
    this.db
      .prepare(
        "UPDATE receipts SET state = 'waiting', failure = NULL WHERE id = ? AND readings = '[]'",
      )
      .run(id);
  }

  /** Saves what a person typed. */
  save(id: number, printed: PrintedReceipt, isConfirmed: boolean): void {
    this.db
      .prepare("UPDATE receipts SET printed = ?, state = ?, checkedBy = ? WHERE id = ?")
      .run(
        JSON.stringify(printed),
        isConfirmed ? "ready" : "review",
        isConfirmed ? "person" : null,
        id,
      );
  }

  remove(id: number): void {
    this.db.prepare("DELETE FROM receipts WHERE id = ?").run(id);
  }

  close(): void {
    this.db.close();
  }
}

function fromRow({ readings, printed, isSample, ...row }: Row): StoredReceipt {
  return {
    ...row,
    readings: JSON.parse(readings) as Readings | [],
    printed: printed === null ? null : (JSON.parse(printed) as PrintedReceipt),
    isSample: isSample === 1,
  };
}
