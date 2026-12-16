"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CHECK_EMAIL, confirmRegistration, normalizeConfirmationCode, resendConfirmation } from "@/lib/registration";
import { getSupabaseClient } from "@/lib/supabase-client";
import { useT } from "./i18n";
import styles from "./login.module.css";

export function EmailConfirmation({ initialEmail = "", justSent = false }: { initialEmail?: string; justSent?: boolean }) {
  const { t } = useT();
  const [email, setEmail] = useState(initialEmail), [code, setCode] = useState("");
  const [busy, setBusy] = useState<"verify" | "resend" | null>(null);
  const [error, setError] = useState(""), [notice, setNotice] = useState(justSent ? CHECK_EMAIL : "");
  const [remaining, setRemaining] = useState(justSent ? 60 : 0);
  const [initialDeadline] = useState(() => justSent ? Date.now() + 60000 : 0);
  const deadline = useRef(initialDeadline);
  const heading = useRef<HTMLHeadingElement>(null), codeField = useRef<HTMLInputElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => { if (error.includes("código")) codeField.current?.focus(); }, [error]);
  useEffect(() => {
    const timer = setInterval(() => setRemaining(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000))), 1000);
    return () => clearInterval(timer);
  }, []);
  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    const client = getSupabaseClient();
    if (!client) { setError("La confirmación no está disponible en este momento."); return; }
    setBusy("verify"); setError(""); setNotice("");
    try {
      const result = await confirmRegistration(client, email, code);
      setCode("");
      if (result.error) setError(result.error);
      else window.location.hash = "inicio";
    } finally { setBusy(null); }
  }
  async function resend() {
    if (busy || remaining > 0) return;
    const client = getSupabaseClient();
    if (!client) { setError("La confirmación no está disponible en este momento."); return; }
    setBusy("resend"); setError(""); setNotice("");
    try {
      const result = await resendConfirmation(client, email);
      if (result.error) setError(result.error);
      else { setNotice(CHECK_EMAIL); setCode(""); deadline.current = Date.now() + 60000; setRemaining(60); }
    } finally { setBusy(null); }
  }
  return <form onSubmit={verify} aria-busy={!!busy} className={styles.form} aria-labelledby="confirmation-title">
    <h2 id="confirmation-title" tabIndex={-1} ref={heading}>{t("Confirma tu correo")}</h2>
    <p className={styles.formIntro}>{t("Introduce el código de 8 dígitos que recibiste. Revisa también spam y comprueba que el correo esté bien escrito.")}</p>
    <label className={styles.field} htmlFor="confirmation-email"><span>{t("Email")}</span>
      <input id="confirmation-email" name="email" type="email" autoComplete="email" autoCapitalize="none" required maxLength={254}
        value={email} disabled={!!busy} onChange={event => { setEmail(event.target.value); setCode(""); setError(""); setNotice(""); }} /></label>
    <label className={styles.field} htmlFor="confirmation-code"><span>{t("Código de confirmación")}</span>
      <input id="confirmation-code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{8}" maxLength={32}
        aria-describedby="confirmation-hint" className={styles.verificationCode} ref={codeField}
        value={code} disabled={!!busy} onChange={event => { setCode(normalizeConfirmationCode(event.target.value)); setError(""); }} /></label>
    <p id="confirmation-hint" className={styles.formIntro}>{t("Usa el último código recibido. Caduca y solo puede utilizarse una vez.")}</p>
    {notice && <p className={styles.notice} role="status">{t(notice)}</p>}
    {error && <p className={styles.error} role="alert">{t(error)}</p>}
    <button type="submit" disabled={!!busy} className={styles.primary}>{t(busy === "verify" ? "Comprobando…" : "Confirmar correo")}</button>
    <button type="button" disabled={!!busy || remaining > 0} className={styles.secondary} onClick={() => void resend()}>
      {busy === "resend" ? t("Enviando…") : remaining > 0 ? t("Reenviar código en {seconds} s", { seconds: remaining }) : t("Reenviar código")}</button>
    <button type="button" disabled={!!busy} className={styles.secondary} onClick={() => { window.location.hash = "login"; }}>{t("Volver a iniciar sesión")}</button>
  </form>;
}
