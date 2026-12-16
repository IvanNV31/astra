"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { AuthController, ProfileLoadError } from "@/lib/auth-controller";
import { activateAccount, clearPrivateState } from "@/lib/demo-store";
import { friendsStore } from "@/lib/social";
import { getSupabaseClient } from "@/lib/supabase-client";
import { register } from "@/lib/registration";
import { PersonalCollectionProvider } from "./personal-collection";
import { forgetCollectionCache } from "@/lib/personal-collection";
import { clearCatalogCache } from "@/lib/catalog-client";
import { OwnProfileProvider } from "./profile-editor";
import AstraWireframe from "./astra-wireframe";
import { ProfileError } from "./account-profile";
import { LoadingState } from "./ui";
import { AuthShell } from "./auth-shell";
import { EmailConfirmation } from "./email-confirmation";
import { PasswordRecovery } from "./password-recovery";
import { useT } from "./i18n";
import styles from "./login.module.css";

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
  const { t } = useT();
  const [controller] = useState(() => new AuthController(getSupabaseClient()?.auth ?? null,
    { activate, clear: () => { friendsStore.reset(); clearPrivateState(); }, identity: async user => {
      const result = await getSupabaseClient()!.from("profiles").select("id,username,display_name,avatar_path").eq("id", user.id).maybeSingle();
      if (result.error) throw new ProfileLoadError("unavailable");
      if (!result.data || result.data.id !== user.id) throw new ProfileLoadError("missing");
      return { ...user, user_metadata: { ...user.user_metadata, username: result.data.username, display_name: result.data.display_name, avatar_path: result.data.avatar_path } };
    } }));
  const auth = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getServerSnapshot);
  useEffect(() => controller.start(), [controller]);
  // La colección guardada en el dispositivo solo vive mientras hay sesión.
  useEffect(() => { if (auth.status === "signed-out") { forgetCollectionCache(); clearCatalogCache(); } }, [auth.status]);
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

  return <AuthShell>
    {auth.status === "loading" ? <div className={styles.form}><LoadingState className="auth-loading" label={t("Comprobando tu sesión…")} /></div>
      : auth.status === "unavailable" ? <div className={styles.form}>
        <p className={styles.error} role="alert">{t(auth.message)}</p>
        <button type="button" className={styles.primary} onClick={() => {
          if (getSupabaseClient()) void controller.restore(true); else window.location.reload();
        }}>{t("Reintentar")}</button>
      </div>
        : <AccessForms message={confirmationError || auth.message} onSignIn={async (email, password) => {
          setConfirmationError("");
          await controller.signIn(email, password);
          if (controller.getSnapshot().status === "signed-in" && window.location.hash === "#login") {
            window.history.replaceState(null, "", "#inicio");
            window.dispatchEvent(new PopStateEvent("popstate"));
          }
        }} />}
  </AuthShell>;
}

function PasswordField({ label, autoComplete, minLength, describedBy, disabled = false }: {
  label: string; autoComplete: "current-password" | "new-password"; minLength?: number; describedBy?: string; disabled?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const { t } = useT();
  return <div className={styles.field}>
    <label htmlFor="password">{label}</label>
    <div className={styles.passwordField}>
      <input id="password" name="password" type={visible ? "text" : "password"} autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off"
        spellCheck={false} required minLength={minLength} maxLength={128} aria-describedby={describedBy} disabled={disabled} />
      <button type="button" className={styles.passwordToggle} aria-controls="password"
        aria-label={`${t(visible ? "Ocultar contraseña" : "Mostrar contraseña")} (${label})`} onClick={() => setVisible(current => !current)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {visible ? <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10 10 0 0 1 12 5c6 0 10 7 10 7a15.4 15.4 0 0 1-2 2.6M6.3 6.3C3.6 8.3 2 12 2 12s4 7 10 7a10 10 0 0 0 5.7-1.7M3 3l18 18" />
            : <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>}
        </svg>
      </button>
    </div>
  </div>;
}

const Spinner = () => <span className="astra-spinner" aria-hidden="true" />;
const go = (hash: string) => { window.location.hash = hash; };

function AccessForms({ message, onSignIn }: { message: string; onSignIn: (email: string, password: string) => Promise<void> }) {
  const [signup, setSignup] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [recover, setRecover] = useState(false);
  const [pendingEmail, setPendingEmail] = useState("");
  const { t } = useT();
  useEffect(() => {
    const update = () => { setSignup(window.location.hash === "#registro"); setConfirm(window.location.hash === "#confirmar-correo"); setRecover(window.location.hash === "#recuperar-contrasena"); };
    update(); window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return <>
    {recover ? <PasswordRecovery /> : confirm ? <EmailConfirmation initialEmail={pendingEmail} justSent={!!pendingEmail} /> : signup ? <RegistrationForm onConfirmation={email => { setPendingEmail(email); go("confirmar-correo"); }} /> : <LoginForm message={message} onSignIn={onSignIn} />}
    {!confirm && !recover && <p className={styles.switchMode}>{t(signup ? "¿Ya tienes cuenta?" : "¿No tienes cuenta?")}{" "}
      <button type="button" onClick={() => go(signup ? "login" : "registro")}>{t(signup ? "Inicia sesión" : "Regístrate")}</button>
    </p>}
  </>;
}

function RegistrationForm({ onConfirmation }: { onConfirmation: (email: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { t } = useT();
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
      else if (result.confirmation) onConfirmation(input.email.trim());
    } finally {
      const password = form.elements.namedItem("password");
      if (password instanceof HTMLInputElement) password.value = "";
      setBusy(false);
    }
  }
  return <form onSubmit={submit} aria-busy={busy} className={styles.form} aria-labelledby="signup-title">
    <h2 id="signup-title">{t("Crear cuenta")}</h2>
    <label className={styles.field} htmlFor="name"><span>{t("Nombre")}</span>
      <input id="name" name="name" autoComplete="name" required maxLength={40} disabled={busy} /></label>
    <div className={styles.field}><label htmlFor="username">{t("Nombre de usuario")}</label>
      <div className={styles.usernameField}><b aria-hidden="true">@</b>
        <input id="username" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" required minLength={3} maxLength={20}
          pattern="[a-zA-Z0-9_]{3,20}" aria-describedby="username-hint" disabled={busy} /></div></div>
    <p id="username-hint" className={styles.formIntro}>{t("De 3 a 20 letras, números o guiones bajos.")}</p>
    <label className={styles.field} htmlFor="email"><span>{t("Email")}</span>
      <input id="email" type="email" name="email" autoComplete="email" autoCapitalize="none" required maxLength={254} disabled={busy} /></label>
    <PasswordField label={t("Contraseña")} autoComplete="new-password" minLength={8} describedBy="password-hint" disabled={busy} />
    <p id="password-hint" className={styles.formIntro}>{t("Al menos 8 caracteres.")}</p>
    {error && <p className={styles.error} role="alert">{t(error)}</p>}
    <button type="submit" disabled={busy} aria-busy={busy} className={styles.primary} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
      {busy && <Spinner />}{t(busy ? "Creando cuenta…" : "Crear cuenta")}</button>
  </form>;
}

function LoginForm({ message, onSignIn }: { message: string; onSignIn: (email: string, password: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const { t } = useT();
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
  return <form onSubmit={submit} aria-busy={busy} className={styles.form} aria-labelledby="signin-title">
    <h2 id="signin-title" ref={heading} tabIndex={-1} className="sr-only">{t("Iniciar sesión")}</h2>
    <label className={styles.field} htmlFor="email"><span>{t("Email")}</span>
      <input id="email" type="email" name="email" autoComplete="email" required autoCapitalize="none" autoCorrect="off" disabled={busy} /></label>
    <PasswordField label={t("Contraseña")} autoComplete="current-password" disabled={busy} />
    <div className={styles.formActions}>
      <button type="button" className={styles.textButton} disabled={busy} onClick={() => go("recuperar-contrasena")}>{t("Olvidé mi contraseña")}</button>
    </div>
    {message && (notice ? <div className={styles.notice} role="status"><strong>{t("Hasta pronto")}</strong><span>{t(message)}</span></div>
      : <p className={styles.error} role="alert">{t(message)}</p>)}
    <button type="submit" disabled={busy} aria-busy={busy} className={styles.primary} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
      {busy && <Spinner />}{t(busy ? "Entrando…" : "Iniciar sesión")}</button>
    <button type="button" disabled={busy} className={styles.secondary} onClick={() => go("confirmar-correo")}>{t("Tengo un código de confirmación")}</button>
  </form>;
}
