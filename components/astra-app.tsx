"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { AuthController } from "@/lib/auth-controller";
import { activateAccount, clearPrivateState } from "@/lib/demo-store";
import { getSupabaseClient } from "@/lib/supabase-client";
import AstraWireframe from "./astra-wireframe";

function activate(user: User) {
  const metadata = user.user_metadata;
  const username = typeof metadata.username === "string" && /^[a-z0-9_]{3,20}$/.test(metadata.username)
    ? metadata.username : "usuario";
  const name = typeof metadata.display_name === "string" && metadata.display_name.trim()
    ? metadata.display_name.trim().slice(0, 40) : user.email?.split("@")[0] || username;
  activateAccount({ id: user.id, name, username });
}

export default function AstraApp() {
  const [controller] = useState(() => new AuthController(getSupabaseClient()?.auth ?? null,
    { activate, clear: clearPrivateState }));
  const auth = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getServerSnapshot);
  useEffect(() => controller.start(), [controller]);
  useEffect(() => {
    const retry = () => { void controller.restore(); };
    const visible = () => { if (document.visibilityState === "visible") retry(); };
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", visible);
    return () => { window.removeEventListener("online", retry); document.removeEventListener("visibilitychange", visible); };
  }, [controller]);

  if (auth.status === "signed-in" && auth.user) return <AstraWireframe key={auth.user.id}
    onSignOut={() => {
      window.history.replaceState(null, "", "#login");
      void controller.signOut();
    }} />;

  return <div className="astra" data-theme="light"><main className="login-page">
    <div className="login-card"><span className="login-symbol" aria-hidden="true">✦</span><h1>Astra</h1>
      <p>Un universo de historias por descubrir.</p>
      {auth.status === "loading" ? <div className="auth-loading" role="status"><LoaderCircle className="auth-spinner" size={23} /><span>Comprobando tu sesión…</span></div>
        : auth.status === "unavailable" ? <div className="auth-unavailable"><p className="form-error" role="alert">{auth.message}</p><button className="button full-width" onClick={() => {
          if (getSupabaseClient()) void controller.restore(true); else window.location.reload();
        }}>Reintentar</button></div>
          : <LoginForm message={auth.message} onSignIn={async (email, password) => {
            await controller.signIn(email, password);
            if (controller.getSnapshot().status === "signed-in" && window.location.hash === "#login") {
              window.history.replaceState(null, "", "#inicio");
              window.dispatchEvent(new PopStateEvent("popstate"));
            }
          }} />}
    </div>
  </main></div>;
}

function LoginForm({ message, onSignIn }: { message: string; onSignIn: (email: string, password: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    try { await onSignIn(String(data.get("email") ?? ""), String(data.get("password") ?? "")); }
    finally {
      const password = form.elements.namedItem("password");
      if (password instanceof HTMLInputElement) password.value = "";
      setBusy(false);
    }
  }
  const notice = message.startsWith("Sesión cerrada");
  return <><form onSubmit={submit} aria-busy={busy}><h2>Iniciar sesión</h2>
    <fieldset disabled={busy} className="auth-fields">
      <label className="field">Correo<input type="email" name="email" placeholder="tu@correo.com" autoComplete="email" required autoCapitalize="none" autoCorrect="off" /></label>
      <label className="field">Contraseña<input type="password" name="password" placeholder="Tu contraseña" autoComplete="current-password" required /></label>
      {message && <p className={notice ? "auth-notice" : "form-error"} role={notice ? "status" : "alert"}>{message}</p>}
      <button className="button primary full-width" type="submit">{busy ? <><LoaderCircle className="auth-spinner" size={16} />Entrando…</> : <>Entrar <ArrowRight size={16} /></>}</button>
    </fieldset>
  </form><p className="login-demo-note">El registro de nuevas cuentas estará disponible próximamente.</p></>;
}
