import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { app } from "@/server/app";
import { Review } from "@/ui/review";

export const dynamic = "force-dynamic";

type Props = PageProps<"/review/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: app().store.get(Number((await params).id))?.name ?? "Not found" };
}

export default async function ReviewPage({ params }: Props) {
  const { store, settings } = app();
  const receipt = store.get(Number((await params).id));
  if (!receipt) notFound();

  const others = store.list().filter(({ id, state }) => state === "review" && id !== receipt.id);
  const next = others.find(({ id }) => id > receipt.id) ?? others[0];
  return (
    <Review
      key={receipt.id}
      receipt={receipt}
      currencyCode={settings.currency.code}
      nextId={next?.id ?? null}
      canReadAgain={settings.model !== null}
    />
  );
}
