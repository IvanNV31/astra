"use client";

import { initialState, type Action } from "./wireframe-state";
import { AccountStore, type AccountIdentity } from "./account-store";

export const serverState = initialState();
const accountStore = new AccountStore(() => typeof window === "undefined" ? null : window.localStorage);

export function getSnapshot() {
  return accountStore.getSnapshot();
}

export function subscribe(listener: () => void) {
  const unsubscribe = accountStore.subscribe(listener);
  const onStorage = (event: StorageEvent) => accountStore.storageChanged(event.key);
  window.addEventListener("storage", onStorage);
  return () => { unsubscribe(); window.removeEventListener("storage", onStorage); };
}

export function dispatch(action: Action): boolean {
  return accountStore.dispatch(action);
}

export const activateAccount = (identity: AccountIdentity) => accountStore.activate(identity);
export const clearPrivateState = () => accountStore.clear();
