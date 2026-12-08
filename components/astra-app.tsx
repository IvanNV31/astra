"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { AuthController, ProfileLoadError } from "@/lib/auth-controller";
import { activateAccount, clearPrivateState } from "@/lib/demo-store";
import { getSupabaseClient } from "@/lib/supabase-client";
import { CHECK_EMAIL, register, registrationError } from "@/lib/registration";
import { PersonalCollectionProvider } from "./personal-collection";
import { OwnProfileProvider } from "./profile-editor";
import AstraWireframe from "./astra-wireframe";
import { ProfileError } from "./account-profile";
import { LoadingState } from "./ui";

function activate(user: User) {
  const metadata = user.user_metadata;
  const username = typeof metadata.username === "string" && /^[a-z0-9_]{3,20}$/.test(metadata.username)
    ? metadata.username : "usuario";
  const name = typeof metadata.display_name === "string" && metadata.display_name.trim()
    ? metadata.display_name.trim() : user.email?.split("@")[0] || username;
  activateAccount({ id: user.id, name, username });
}

export default function AstraApp() {
  const [confirmationError, setConfirmationError] = useState("");
  const [controller] = useState(() => new AuthController(getSupabaseClient()?.auth ?? null,
    { activate, clear: clearPrivateState, identity: async user => {
      const result = await getSupabaseClient()!.from("profiles").select("id,username,display_name,avatar_path").eq("id", user.id).maybeSingle();
      if (result.error) throw new ProfileLoadError("unavailable");
      if (!result.data || result.data.id !== user.id) throw new ProfileLoadError("missing");
      return { ...user, user_metadata: { ...user.user_metadata, username: result.data.username, display_name: result.data.display_name, avatar_path: result.data.avatar_path } };
    } }));
  const auth = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getServerSnapshot);
  useEffect(() => controller.start(), [controller]);
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.has("error") || hash.has("error_description")) {
      const timer = setTimeout(() => {
        setConfirmationError("El enlace no es válido o ha caducado. Vuelve a registrarte para solicitar otro correo, o inicia sesión si ya confirmaste tu cuenta.");
        window.history.replaceState(null, "", `${window.location.pathname}#login`);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, []);
  useEffect(() => {
    const retry = () => { void controller.restore(); };
    const visible = () => { if (document.visibilityState === "visible") retry(); };
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", visible);
    return () => { window.removeEventListener("online", retry); document.removeEventListener("visibilitychange", visible); };
  }, [controller]);

  const signOut = () => {
    window.history.replaceState(null, "", "#login");
    void controller.signOut();
  };
  if (auth.status === "signed-in" && auth.user) return <OwnProfileProvider key={auth.user.id} initial={{id:auth.user.id,display_name:auth.user.user_metadata.display_name,username:auth.user.user_metadata.username,avatar_path:auth.user.user_metadata.avatar_path ?? null}}><PersonalCollectionProvider key={auth.user.id} userId={auth.user.id}><AstraWireframe onSignOut={signOut} /></PersonalCollectionProvider></OwnProfileProvider>;
  if (auth.status === "profile-error") return <ProfileError message={auth.message}
    onRetry={() => void controller.restore(true)} onSignOut={signOut} />;

  return <div className="astra" data-theme="light"><main className="login-page">
    <div className="login-card"><span className="login-symbol" aria-hidden="true">✦</span><h1>Astra</h1>
      <p>Un universo de historias por descubrir.</p>
      {auth.status === "loading" ? <LoadingState className="auth-loading" label="Comprobando tu sesión…" />
        : auth.status === "unavailable" ? <div className="auth-unavailable"><p className="form-error" role="alert">{auth.message}</p><button className="button full-width" onClick={() => {
          if (getSupabaseClient()) void controller.restore(true); else window.location.reload();
        }}>Reintentar</button></div>
          : <AccessForms message={confirmationError || auth.message} onSignIn={async (email, password) => {
            setConfirmationError("");
            await controller.signIn(email, password);
            if (controller.getSnapshot().status === "signed-in" && window.location.hash === "#login") {
              window.history.replaceState(null, "", "#inicio");
              window.dispatchEvent(new PopStateEvent("popstate"));
            }
          }} />}
    </div>
  </main></div>;
}

function AccessForms({ message, onSignIn }: { message: string; onSignIn: (email: string, password: string) => Promise<void> }) {
  const [signup, setSignup] = useState(false);
  useEffect(() => {
    const update = () => setSignup(window.location.hash === "#registro");
    update(); window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return signup ? <RegistrationForm /> : <LoginForm message={message} onSignIn={onSignIn} />;
}

function RegistrationForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [resent, setResent] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    const form = event.currentTarget, values = new FormData(form);
    setBusy(true); setError("");
    const input = { email: String(values.get("email") ?? ""), password: String(values.get("password") ?? ""),
      username: String(values.get("username") ?? "").trim().toLowerCase(), name: String(values.get("name") ?? "") };
    try {
      const client = getSupabaseClient();
      if (!client) { setError("El registro no está disponible en este momento."); return; }
      const result = await register(client, input, window.location.origin);
      if (result.error) setError(result.error);
      else if (result.confirmation) { setEmail(input.email.trim()); setSent(true); }
    } finally {
      const password = form.elements.namedItem("password");
      if (password instanceof HTMLInputElement) password.value = "";
      setBusy(false);
    }
  }
  async function resend() {
    if (busy || resent) return;
    setBusy(true); setError("");
    try {
      const result = await getSupabaseClient()!.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${window.location.origin}/` } });
      if (result.error) setError(registrationError(result.error)); else setResent(true);
    } catch { setError("No pudimos conectar. Inténtalo de nuevo."); }
    finally { setBusy(false); }
  }
  return <>{sent ? <section><h2 tabIndex={-1} ref={node => node?.focus()}>Revisa tu correo</h2><p role="status" className="auth-notice">{CHECK_EMAIL}</p>
    <p className="form-hint">El enlace abrirá Astra y completará tu acceso. Revisa también la carpeta de spam.</p>
    <button className="button full-width" disabled={busy || resent} onClick={() => void resend()}>{resent ? "Solicitud enviada" : busy ? "Enviando…" : "Reenviar confirmación"}</button>
  </section> : <form onSubmit={submit} aria-busy={busy}><h2>Crear cuenta</h2><fieldset disabled={busy} className="auth-fields">
    <label className="field">Nombre<input name="name" autoComplete="name" required maxLength={40} /></label>
    <label className="field">@usuario<input name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" required minLength={3} maxLength={20} pattern="[a-zA-Z0-9_]{3,20}" aria-describedby="username-hint" /></label>
    <p id="username-hint" className="form-hint">De 3 a 20 letras, números o guiones bajos. Se guardará en minúsculas.</p>
    <label className="field">Correo<input type="email" name="email" autoComplete="email" autoCapitalize="none" required maxLength={254} /></label>
    <label className="field">Contraseña<input type="password" name="password" autoComplete="new-password" required minLength={8} maxLength={128} aria-describedby="password-hint" /></label>
    <p id="password-hint" className="form-hint">Al menos 8 caracteres.</p>
    <button className="button primary full-width" type="submit">{busy ? <><LoaderCircle className="auth-spinner" size={16} />Creando cuenta…</> : "Crear cuenta"}</button>
  </fieldset></form>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <p className="login-demo-note"><a className="text-button" href="#login">Ya tengo una cuenta · Iniciar sesión</a></p>
  </>;
}

function LoginForm({ message, onSignIn }: { message: string; onSignIn: (email: string, password: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (message.startsWith("Sesión cerrada")) heading.current?.focus(); }, [message]);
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
  return <><form onSubmit={submit} aria-busy={busy}><h2 ref={heading} tabIndex={-1}>Iniciar sesión</h2>
    <fieldset disabled={busy} className="auth-fields">
      <label className="field">Correo<input type="email" name="email" placeholder="tu@correo.com" autoComplete="email" required autoCapitalize="none" autoCorrect="off" /></label>
      <label className="field">Contraseña<input type="password" name="password" placeholder="Tu contraseña" autoComplete="current-password" required /></label>
      {message && <p className={notice ? "auth-notice" : "form-error"} role={notice ? "status" : "alert"}>{message}</p>}
      <button className="button primary full-width" type="submit">{busy ? <><LoaderCircle className="auth-spinner" size={16} />Entrando…</> : <>Entrar <ArrowRight size={16} /></>}</button>
    </fieldset>
  </form><p className="login-demo-note">¿Primera vez en Astra? <a className="text-button" href="#registro">Crear cuenta</a></p></>;
}
