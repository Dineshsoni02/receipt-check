/** Goes on with the receipts that were waiting when the server stopped. */
export async function register(): Promise<void> {
  // In this form the import is left out of the build for the edge runtime, which has no files.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { app } = await import("./server/app");
    const { store, queue } = app();
    store.putBack();
    void queue.start();
  }
}
