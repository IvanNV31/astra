"use client";

import { initialState, reducer, restoreState, STORAGE_KEY, type Action, type DemoState } from "./wireframe-state";

export const serverState = initialState();
let snapshot: DemoState | undefined;
const listeners = new Set<() => void>();

export function getSnapshot() {
  if (!snapshot) {
    try { snapshot = restoreState(window.localStorage.getItem(STORAGE_KEY)); }
    catch { snapshot = initialState(); }
  }
  return snapshot;
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      snapshot = undefined;
      listeners.forEach(notify => notify());
    }
  };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}

export function dispatch(action: Action): boolean {
  snapshot = reducer(getSnapshot(), action);
  let persisted = true;
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot)); }
  catch { persisted = false; }
  listeners.forEach(notify => notify());
  return persisted;
}
