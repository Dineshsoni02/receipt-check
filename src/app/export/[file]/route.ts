import { type Entry, itemsCsv, receiptsCsv } from "@/core/csv";
import { app } from "@/server/app";

const FILES = { "receipts.csv": receiptsCsv, "items.csv": itemsCsv };

export async function GET(
  _: Request,
  { params }: RouteContext<"/export/[file]">,
): Promise<Response> {
  const { file } = await params;
  if (!Object.hasOwn(FILES, file)) return new Response("There is no such file.", { status: 404 });

  const { store, settings } = app();
  const entries = store
    .list()
    .flatMap(({ id, name, state, printed, checkedBy }): Entry[] =>
      state === "ready" && printed && checkedBy ? [{ id, photo: name, printed, checkedBy }] : [],
    );
  const text = FILES[file as keyof typeof FILES](entries, settings.currency);
  return new Response(text, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file}"`,
      "Cache-Control": "no-store",
    },
  });
}
