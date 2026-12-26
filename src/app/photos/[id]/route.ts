import type { NextRequest } from "next/server";
import { app } from "@/server/app";

/** The stored photo, or with "?size=thumbnail" a small version for lists. */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/photos/[id]">,
): Promise<Response> {
  const id = Number((await params).id);
  const isSmall = request.nextUrl.searchParams.get("size") === "thumbnail";
  const photo = app().store.photo(id, isSmall ? "thumbnail" : "photo");
  if (!photo) return new Response("There is no such photo.", { status: 404 });
  return new Response(new Uint8Array(photo), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-cache" },
  });
}
