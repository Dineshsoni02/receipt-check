"use client";

import { type ChangeEvent, type DragEvent, useState } from "react";
import { addPhoto } from "@/app/actions";
import styles from "./drop-area.module.css";
import { useInteractive } from "./use-interactive";

const MOST_BYTES = 20 * 1024 * 1024;

export function DropArea({ note }: { note: string }) {
  const isInteractive = useInteractive();
  const [isOver, setIsOver] = useState(false);
  const [progress, setProgress] = useState("");
  const [problems, setProblems] = useState<string[]>([]);

  async function add(files: File[]) {
    setProblems([]);
    for (const [i, file] of files.entries()) {
      setProgress(
        files.length > 1 ? `Adding ${i + 1} of ${files.length} photos` : "Adding the photo",
      );
      const problem = await upload(file);
      if (problem) setProblems((all) => [...all, problem]);
    }
    setProgress("");
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setIsOver(false);
    void add([...event.dataTransfer.files]);
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    void add([...(event.target.files ?? [])]);
    // Otherwise choosing the same file again wouldn't be a change.
    event.target.value = "";
  }

  return (
    <div>
      <label
        className={styles.area}
        data-over={isOver}
        onDragOver={(event) => {
          event.preventDefault();
          setIsOver(true);
        }}
        onDragLeave={() => setIsOver(false)}
        onDrop={drop}
      >
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className={styles.input}
          onChange={choose}
          disabled={!isInteractive || progress !== ""}
        />
        <span className={styles.call}>
          {progress || "Choose photos of receipts, or drop them here"}
        </span>
        <span className={styles.note}>{note}</span>
      </label>
      {problems.length > 0 && (
        <ul className={styles.problems} role="alert">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function upload(file: File): Promise<string | null> {
  if (file.size > MOST_BYTES) return `${file.name} is larger than 20 MB.`;
  const form = new FormData();
  form.set("photo", file);
  try {
    return await addPhoto(form);
  } catch {
    return `${file.name} couldn't be added. Is the server still running?`;
  }
}
