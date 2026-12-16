import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";

interface AuthFailure { message: string; status?: number; code?: string; name?: string }
export interface AuthPort {
  getSession(): Promise<{ data: { session: Session | null }; error: AuthFailure | null }>;
  getUser(jwt?: string): Promise<{ data: { user: User | null }; error: AuthFailure | null }>;
  signInWithPassword(credentials: { email: string; password: string }): Promise<{ data: { session: Session | null }; error: AuthFailure | null }>;
  signOut(options: { scope: "local" }): Promise<{ error: AuthFailure | null }>;
  onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void): { data: { subscription: { unsubscribe(): void } } };
}
export interface AuthSnapshot {
  status: "loading" | "signed-out" | "signed-in" | "unavailable" | "profile-error";
  user: User | null;
  message: string;
}
export const LOADING_AUTH: AuthSnapshot = { status: "loading", user: null, message: "" };

export class ProfileLoadError extends Error {
  constructor(reason: "missing" | "unavailable") {
    super(reason === "missing" ? "No encontramos tu perfil. Tu cuenta sigue existiendo; reintenta o cierra la sesión."
      : "No pudimos cargar tu perfil. Comprueba tu conexión y vuelve a intentarlo.");
    this.name = "ProfileLoadError";
  }
}

export function authErrorMessage(error: AuthFailure): string {
  if (error.code === "email_not_confirmed") return "Confirma tu correo antes de iniciar sesión.";
  if (error.status === 429) return "Demasiados intentos. Espera un momento e inténtalo de nuevo.";
  if (error.code === "invalid_credentials" || error.status === 400) return "El correo o la contraseña no son correctos.";
  return "No pudimos conectar con el servicio. Comprueba tu conexión e inténtalo de nuevo.";
}

export class AuthController {
  private auth: AuthPort | null;
  private activate: (user: User) => void;
  private clear: () => void;
  private identity: (user: User) => Promise<User>;
  private snapshot: AuthSnapshot = LOADING_AUTH;
  private listeners = new Set<() => void>();
  private epoch = 0;
  private alive = false;
  private expiry: ReturnType<typeof setTimeout> | null = null;
  private logoutPending = false;
  private signedOutMessage = "";
  constructor(auth: AuthPort | null, lifecycle: { activate(user: User): void; clear(): void; identity?(user: User): Promise<User> }) {
    this.auth = auth; this.activate = lifecycle.activate; this.clear = lifecycle.clear;
    this.identity = lifecycle.identity ?? (async user => user);
  }
  getSnapshot = () => this.snapshot;
  getServerSnapshot = () => LOADING_AUTH;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private publish(next: AuthSnapshot) { this.snapshot = next; this.listeners.forEach(notify => notify()); }
  private cancelExpiry() { if (this.expiry) clearTimeout(this.expiry); this.expiry = null; }
  private valid(ticket: number) { return this.alive && ticket === this.epoch && !this.logoutPending; }
  private forget(message = "") {
    ++this.epoch; this.cancelExpiry(); this.clear();
    this.publish({ status: "signed-out", user: null, message });
  }
  start() {
    this.alive = true;
    if (!this.auth) {
      this.clear(); this.publish({ status: "unavailable", user: null, message: "El acceso no está disponible en este momento." });
      return () => { this.alive = false; };
    }
    const { data } = this.auth.onAuthStateChange((event, session) => {
      if (!this.alive) return;
      if (event === "SIGNED_OUT") { this.forget(this.signedOutMessage || "Tu sesión terminó. Vuelve a iniciar sesión."); return; }
      if (!session) { if (event === "INITIAL_SESSION") this.forget(); return; }
      if (this.logoutPending) return;
      const ticket = ++this.epoch;
      if (this.snapshot.user?.id !== session.user.id) {
        if (this.snapshot.user) this.clear();
        this.publish(LOADING_AUTH);
      }
      // SDK callbacks must return before making another Auth call (avoids its session lock).
      setTimeout(() => { if (this.valid(ticket)) void this.verify(session, ticket); }, 0);
    });
    void this.restore();
    return () => { this.alive = false; ++this.epoch; this.cancelExpiry(); data.subscription.unsubscribe(); };
  }
  restore = async (hide = false) => {
    if (!this.auth || !this.alive || this.logoutPending) return;
    const ticket = ++this.epoch;
    // A connectivity/visibility check must not unmount an anonymous registration draft.
    if (hide || ["unavailable", "profile-error"].includes(this.snapshot.status)) this.publish(LOADING_AUTH);
    try {
      const { data, error } = await this.auth.getSession();
      if (!this.valid(ticket)) return;
      if (error) { this.fail(error, ticket); return; }
      if (!data.session) { this.forget(); return; }
      await this.verify(data.session, ticket);
    } catch { this.fail({ message: "Network unavailable" }, ticket); }
  };
  private fail(error: AuthFailure, ticket: number) {
    if (!this.valid(ticket)) return;
    this.cancelExpiry(); this.clear();
    if ([400, 401, 403].includes(error.status ?? 0) || error.code === "refresh_token_not_found") {
      this.signedOutMessage = "Tu sesión terminó. Vuelve a iniciar sesión.";
      this.forget(this.signedOutMessage);
      void this.auth?.signOut({ scope: "local" }).catch(() => undefined);
    } else this.publish({ status: "unavailable", user: null, message: authErrorMessage(error) });
  }
  private async verify(session: Session, ticket: number) {
    if (!this.auth) return;
    try {
      // El perfil se pide a la vez que se verifica el usuario (antes iban en serie); su resultado
      // solo se usa si la verificación confirma la misma identidad.
      const profiled = this.identity(session.user).then(user => ({ user }), (failure: unknown) => ({ failure }));
      const { data, error } = await this.auth.getUser(session.access_token);
      if (!this.valid(ticket)) return;
      if (error || !data.user || data.user.id !== session.user.id) {
        this.fail(error ?? { message: "Invalid identity", status: 401 }, ticket); return;
      }
      let identity: User;
      try {
        const result = await profiled;
        if ("failure" in result) throw result.failure;
        identity = { ...data.user, user_metadata: { ...data.user.user_metadata, ...result.user.user_metadata } };
      }
      catch (error) {
        if (!this.valid(ticket)) return;
        this.cancelExpiry(); this.clear();
        this.publish({ status: "profile-error", user: null,
          message: error instanceof ProfileLoadError ? error.message : new ProfileLoadError("unavailable").message });
        return;
      }
      if (!this.valid(ticket)) return;
      this.activate(identity);
      this.publish({ status: "signed-in", user: identity, message: "" });
      this.cancelExpiry();
      if (session.expires_at) this.expiry = setTimeout(() => { void this.restore(true); },
        Math.min(2147483647, Math.max(1, session.expires_at * 1000 - Date.now() + 50)));
    } catch { this.fail({ message: "Network unavailable" }, ticket); }
  }
  signIn = async (email: string, password: string) => {
    if (!this.auth || !this.alive) return;
    this.signedOutMessage = "";
    const ticket = ++this.epoch;
    try {
      const { data, error } = await this.auth.signInWithPassword({ email: email.trim(), password });
      if (!this.alive || this.logoutPending) return;
      if (error || !data.session) {
        this.forget(error ? authErrorMessage(error) : "No pudimos iniciar la sesión."); return;
      }
      await this.verify(data.session, ++this.epoch);
    } catch { if (this.valid(ticket)) this.forget("No pudimos conectar. Comprueba tu conexión e inténtalo de nuevo."); }
  };
  signOut = async () => {
    this.logoutPending = true;
    this.signedOutMessage = "Sesión cerrada.";
    this.forget(this.signedOutMessage);
    try {
      const result = await this.auth?.signOut({ scope: "local" });
      if (result?.error && this.alive) this.publish({ status: "signed-out", user: null,
        message: "Sesión cerrada en este navegador. No se pudo confirmar el cierre en el servidor." });
    } catch {
      if (this.alive) this.publish({ status: "signed-out", user: null,
        message: "Sesión cerrada en este navegador. No se pudo confirmar el cierre en el servidor." });
    } finally { this.logoutPending = false; }
  };
}
