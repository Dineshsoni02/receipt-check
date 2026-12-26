import { useSyncExternalStore } from "react";

const neverChanges = () => () => {};

/**
 * False until React handles what a person does on a page that was just loaded. Until then, typed
 * text or a chosen photo would get lost, so nothing should take it.
 */
export function useInteractive(): boolean {
  return useSyncExternalStore(
    neverChanges,
    () => true,
    () => false,
  );
}
