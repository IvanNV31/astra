import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types.ts";
import type { CatalogTitle } from "./catalog-client.ts";
export type ListParticipant = { id: string; name: string; username: string; role: "owner" | "editor" | "viewer" };
export type ComparedTitle = { id: string; item: CatalogTitle; opinions: { user_id: string; score: number | null }[]; average: number | null; difference: number | null; rated_count: number };
export type ListDetail = { list: { id: string; name: string; description: string; owner_id: string }; role: "owner" | "editor" | "viewer"; participants: ListParticipant[]; titles: ComparedTitle[] };
export type ComparisonSnapshot = { status: "loading" | "ready" | "error" | "denied"; detail: ListDetail | null; error: string; live: "connecting" | "connected" | "disconnected" };
export class ListComparisonController {
  private state: ComparisonSnapshot = { status: "loading", detail: null, error: "", live: "connecting" };
  private listeners = new Set<() => void>();
  private epoch = 0;
  private abort: AbortController | null = null;
  private alive = false;
  private stop: (() => void) | null = null;
  readonly listId: string; readonly userId: string; private client: SupabaseClient<Database>; private onChange: () => void;
  constructor(listId: string,userId: string,client: SupabaseClient<Database>,onChange: () => void) { this.listId=listId; this.userId=userId; this.client=client; this.onChange=onChange; }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener); };
  private emit(change: Partial<ComparisonSnapshot>) { this.state = { ...this.state, ...change }; this.listeners.forEach(listener => listener()); }
  async refresh() {
    const epoch = ++this.epoch;
    this.abort?.abort(); const abort = this.abort = new AbortController();
    try {
      const auth = await this.client.auth.getSession();
      if (epoch !== this.epoch) return;
      if (auth.error || auth.data.session?.user.id !== this.userId) throw new Error("account_changed");
      const result = await this.client.rpc("get_list_detail", { p_list: this.listId })
        .setHeader("Authorization", `Bearer ${auth.data.session.access_token}`).abortSignal(abort.signal);
      if (epoch !== this.epoch) return;
      if (result.error) {
        this.emit({ status: result.error.code === "42501" ? "denied" : "error", detail: null,
          error: result.error.code === "42501" ? "Ya no tienes acceso a esta lista." : "No pudimos actualizar la comparación. Reintenta para ver las notas guardadas." });
        if (result.error.code === "42501") this.onChange();
        return;
      }
      if (!result.data) throw new Error("missing_data");
      this.emit({ status: "ready", detail: result.data as unknown as ListDetail, error: "" });
    } catch { if (epoch === this.epoch) this.emit({ status: "error", detail: null, error: "No pudimos actualizar la comparación. Reintenta para ver las notas guardadas." }); }
  }
  start() {
    this.alive=true;
    void this.refresh();
    const changed = () => { if (this.alive) { void this.refresh(); this.onChange(); } };
    const channel = this.client.channel(`list:${this.listId}:${crypto.randomUUID()}`,{config:{postgres_changes_options:{wait:true}}})
      .on("postgres_changes", { event: "*", schema: "public", table: "list_updates", filter: `list_id=eq.${this.listId}` }, changed)
      .subscribe(status => {
        if (!this.alive) return;
        this.emit({ live: status === "SUBSCRIBED" ? "connected" : status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED" ? "disconnected" : "connecting" });
        if (status === "SUBSCRIBED") changed(); // Reconcile changes between initial fetch and subscription.
      });
    const visible = () => { if (document.visibilityState === "visible") changed(); };
    window.addEventListener("online", changed); window.addEventListener("focus", changed); document.addEventListener("visibilitychange", visible);
    this.stop = () => { void this.client.removeChannel(channel); window.removeEventListener("online", changed); window.removeEventListener("focus", changed); document.removeEventListener("visibilitychange", visible); };
    return () => this.dispose();
  }
  dispose() { this.alive=false; ++this.epoch; this.abort?.abort(); this.stop?.(); this.stop = null; this.state = { status: "loading", detail: null, error: "", live: "disconnected" }; }
}
