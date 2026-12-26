/** Goes on with the receipts that were waiting when the server stopped. */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { app } = await import("./server/app");
  const { store, queue } = app();
  store.putBack();
  void queue.start();
}
