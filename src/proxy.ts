/**
 * There is no sign-in, so the app only answers under this computer's own names. Otherwise, a website
 * could point its own name at 127.0.0.1 and read the receipts ("DNS rebinding").
 */
export function proxy(): Response {
  return new Response("Open http://127.0.0.1:3700 instead.", { status: 400 });
}

/** Runs only for requests with any other host name. The names are patterns for the whole host. */
export const config = {
  matcher: [
    {
      source: "/:path*",
      missing: [
        { type: "host", value: "127\\.0\\.0\\.1" },
        { type: "host", value: "localhost" },
      ],
    },
  ],
};
