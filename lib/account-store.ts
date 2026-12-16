import { initialState, reducer, restoreState, STORAGE_KEY, type Action, type DemoState } from "./wireframe-state.ts";

export const ACCOUNT_CACHE_PREFIX = "astra-account-preview-v1:";
export interface AccountIdentity { id: string; name: string; username: string }
export interface AccountStorage {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class AccountStore {
  private storage: () => AccountStorage | null;
  private identity: AccountIdentity | null = null;
  private snapshot: DemoState = initialState();
  private listeners = new Set<() => void>();
  constructor(storage: () => AccountStorage | null) { this.storage = storage; }
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private emit() { this.listeners.forEach(notify => notify()); }
  private applyIdentity(state: DemoState): DemoState {
    return this.identity ? { ...state, preferences: { ...state.preferences,
      name: this.identity.name, username: this.identity.username } } : state;
  }
  activate(identity: AccountIdentity) {
    if (this.identity?.id !== identity.id) {
      if (this.identity) this.clear();
      this.identity = identity;
      let raw: string | null = null;
      try {
        const storage = this.storage();
        if (storage) {
          storage.removeItem(STORAGE_KEY);
          const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
          const own = ACCOUNT_CACHE_PREFIX + identity.id;
          for (const key of keys) if (key?.startsWith(ACCOUNT_CACHE_PREFIX) && key !== own && !key.startsWith(own + ":")) storage.removeItem(key);
          raw = storage.getItem(ACCOUNT_CACHE_PREFIX + identity.id);
        }
      } catch { /* Session-only preview. */ }
      this.snapshot = this.applyIdentity(restoreState(raw));
    } else {
      this.identity = identity;
      this.snapshot = this.applyIdentity(this.snapshot);
    }
    this.emit();
  }
  clear() {
    try {
      const storage = this.storage();
      if (storage) {
        const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
        for (const key of keys) if (key && (key === STORAGE_KEY || key.startsWith(ACCOUNT_CACHE_PREFIX))) storage.removeItem(key);
      }
    } catch { /* Clearing in-memory state must succeed even if storage is blocked. */ }
    this.identity = null;
    this.snapshot = initialState();
    this.emit();
  }
  storageChanged(key: string | null) {
    if (!this.identity || (key !== null && key !== ACCOUNT_CACHE_PREFIX + this.identity.id)) return;
    try { this.snapshot = this.applyIdentity(restoreState(this.storage()?.getItem(ACCOUNT_CACHE_PREFIX + this.identity.id) ?? null)); }
    catch { this.snapshot = this.applyIdentity(initialState()); }
    this.emit();
  }
  dispatch(action: Action): boolean {
    if (!this.identity) return false;
    this.snapshot = this.applyIdentity(reducer(this.snapshot, action));
    let saved = true;
    try {
      const storage = this.storage();
      if (!storage) saved = false;
      else storage.setItem(ACCOUNT_CACHE_PREFIX + this.identity.id, JSON.stringify(this.snapshot));
    } catch { saved = false; }
    this.emit();
    return saved;
  }
}
