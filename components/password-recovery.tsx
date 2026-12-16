"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createRecoveryClient } from "@/lib/supabase-client";
import { RECOVERY_SENT, recoverPassword, requestPasswordRecovery } from "@/lib/password-recovery";
import { normalizeConfirmationCode } from "@/lib/registration";
import { useT } from "./i18n";
import styles from "./login.module.css";

export function PasswordRecovery() {
  const [client] = useState(createRecoveryClient);
  const { t } = useT();
  const [email, setEmail] = useState(""), [code, setCode] = useState("");
  const [sent, setSent] = useState(false), [done, setDone] = useState(false);
  const [busy, setBusy] = useState<"send" | "save" | null>(null);
  const [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [remaining, setRemaining] = useState(0);
  const deadline = useRef(0), heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    const timer = setInterval(() => setRemaining(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000))), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => () => { void client?.auth.signOut({ scope: "local" }).catch(() => undefined); }, [client]);
  async function send() {
    if (busy || remaining > 0) return;
    if (!client) { setError("La recuperación no está disponible en este momento."); return; }
    setBusy("send"); setError(""); setNotice("");
    try {
      const result = await requestPasswordRecovery(client, email);
      if (result.error) setError(result.error);
      else { setSent(true); setCode(""); setNotice(RECOVERY_SENT); deadline.current = Date.now() + 60000; setRemaining(60); }
    } finally { setBusy(null); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    if (!sent) { await send(); return; }
    if (!client) { setError("La recuperación no está disponible en este momento."); return; }
    const form = event.currentTarget, values = new FormData(form);
    setBusy("save"); setError(""); setNotice("");
    try {
      const result = await recoverPassword(client, email, code, String(values.get("password") ?? ""), String(values.get("repeated") ?? ""));
      if (result.error) setError(result.error);
      else { setDone(true); setNotice("Contraseña actualizada. Ya puedes iniciar sesión con tu nueva contraseña."); }
    } finally {
      setCode("");
      for (const name of ["password", "repeated"]) {
        const input = form.elements.namedItem(name);
        if (input instanceof HTMLInputElement) input.value = "";
      }
      setBusy(null);
    }
  }
  return <form onSubmit={submit} aria-busy={!!busy} className={styles.form} aria-labelledby="recovery-title">
    <h2 id="recovery-title" tabIndex={-1} ref={heading}>{t("Recuperar contraseña")}</h2>
    {!done && <>
      <p className={styles.formIntro}>{t("Solicita un código de recuperación para elegir una nueva contraseña. Es diferente al código de confirmación del registro.")}</p>
      <label className={styles.field} htmlFor="recovery-email"><span>{t("Email")}</span>
        <input id="recovery-email" type="email" name="email" required autoComplete="email" autoCapitalize="none" maxLength={254}
          value={email} disabled={!!busy} onChange={event => { setEmail(event.target.value); setSent(false); setCode(""); setError(""); setNotice(""); }} /></label>
      {sent && <>
        <label className={styles.field} htmlFor="recovery-code"><span>{t("Código de recuperación")}</span>
          <input id="recovery-code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{8}" maxLength={32}
            className={styles.verificationCode} value={code} disabled={!!busy} onChange={event => setCode(normalizeConfirmationCode(event.target.value))} /></label>
        <label className={styles.field} htmlFor="recovery-password"><span>{t("Nueva contraseña")}</span>
          <input id="recovery-password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} aria-describedby="recovery-password-hint" disabled={!!busy} /></label>
        <label className={styles.field} htmlFor="recovery-repeated"><span>{t("Repite la nueva contraseña")}</span>
          <input id="recovery-repeated" name="repeated" type="password" autoComplete="new-password" required minLength={8} maxLength={128} disabled={!!busy} /></label>
        <p id="recovery-password-hint" className={styles.formIntro}>{t("De 8 a 128 caracteres. Usa el último código recibido; caduca y solo puede usarse una vez.")}</p>
      </>}
    </>}
    {notice && <p className={styles.notice} role="status">{t(notice)}</p>}
    {error && <p className={styles.error} role="alert">{t(error)}</p>}
    {!done && <button type="submit" disabled={!!busy || (!sent && remaining > 0)} className={styles.primary}>
      {t(busy === "save" ? "Guardando…" : busy === "send" ? "Enviando…" : sent ? "Guardar nueva contraseña" : "Enviar código de recuperación")}</button>}
    {!done && sent && <button type="button" disabled={!!busy || remaining > 0} className={styles.secondary} onClick={() => void send()}>
      {remaining > 0 ? t("Reenviar código en {seconds} s", { seconds: remaining }) : t("Reenviar código de recuperación")}</button>}
    <button type="button" disabled={!!busy} className={styles.secondary} onClick={() => { window.location.hash = "login"; }}>{t("Volver a iniciar sesión")}</button>
  </form>;
}
