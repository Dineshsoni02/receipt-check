"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { checkReceipt } from "@/core/check";
import type { PrintedReceipt } from "@/core/receipt";
import { printedReceipt } from "@/reader/schema";
import { app } from "@/server/app";
import { preparePhoto } from "@/server/photo";
import * as samples from "@/server/samples";

/** Returns what to tell the person, or null if the photo was added. */
export async function addPhoto(form: FormData): Promise<string | null> {
  const file = form.get("photo");
  if (!(file instanceof File)) return "There is no photo.";
  const bytes = Buffer.from(await file.arrayBuffer());
  const photo = await preparePhoto(bytes).catch(() => null);
  if (!photo) return `${file.name} can't be opened. Use a JPEG, PNG or WebP image.`;

  const { store, queue } = app();
  if (store.add(file.name, bytes, photo) === null) return `${file.name} was already added.`;
  void queue.start();
  revalidatePath("/");
  return null;
}

export async function addSamples(): Promise<void> {
  const { store, settings } = app();
  await samples.addSamples(store, settings.currency);
  revalidatePath("/");
}

/**
 * Saves what a person typed. Returns the next receipt to review after a confirmation, or null if
 * there is none.
 */
export async function saveReceipt(
  id: number,
  typed: PrintedReceipt,
  isConfirmed: boolean,
): Promise<number | null> {
  const receiptId = parseId(id);
  const printed = printedReceipt.parse(typed);
  const { store, settings } = app();
  if (isConfirmed && !checkReceipt(printed, settings.currency).confirmable) {
    throw new Error("A receipt needs a total, and every number has to be readable.");
  }
  store.save(receiptId, printed, isConfirmed);
  revalidatePath("/");
  if (!isConfirmed) return null;
  const open = store.list().filter(({ state }) => state === "review");
  return (open.find((receipt) => receipt.id > receiptId) ?? open[0])?.id ?? null;
}

export async function removeReceipt(id: number): Promise<void> {
  app().store.remove(parseId(id));
  revalidatePath("/");
}

/** Lets the model read a photo that it couldn't read before. */
export async function readAgain(id: number): Promise<void> {
  const { store, queue } = app();
  store.readAgain(parseId(id));
  void queue.start();
  revalidatePath("/");
}

/** Goes on after the queue stopped, such as on the next day. */
export async function goOn(): Promise<void> {
  void app().queue.start();
  revalidatePath("/");
}

function parseId(id: unknown): number {
  return z.int().positive().parse(id);
}
