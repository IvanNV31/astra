"use client";

import { useEffect, useState } from "react";
import { loadTitleSocial, saveReview, SocialError, type TitleSocial } from "@/lib/social";
import { StarRow } from "./star-row";
import { useT } from "./i18n";

// AST-059: nota general de Astra (todas las cuentas, sin necesidad de ser amigos), notas y
// comentarios de tus amigos y tu propio comentario sobre el título.
export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? "").join("") || "·";
}

export function TitleSocialPanel({ titleId, version }: { titleId: string; version: string }) {
  const { t, locale } = useT();
  const fmt = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const [data, setData] = useState<TitleSocial | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  // `version` cambia cuando cambia tu nota, para recalcular la media de Astra.
  useEffect(() => {
    let active = true;
    loadTitleSocial(titleId).then(value => { if (active) { setData(value); setFailed(false); } }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [titleId, version]);

  const mine = data?.mine ?? "";
  const text = draft ?? mine;
  const save = async () => {
    setSaving(true); setNotice("");
    try {
      await saveReview(titleId, text);
      setData(previous => previous && { ...previous, mine: text.trim() || null });
      setDraft(null);
      setNotice(text.trim() ? "Comentario guardado" : "Comentario borrado");
    } catch (error) {
      setNotice(error instanceof SocialError ? error.message : "No pudimos guardar tu comentario.");
    } finally { setSaving(false); }
  };

  if (failed) return <section className="astra-social" aria-labelledby="astra-social-heading">
    <h2 id="astra-social-heading">{t("En Astra")}</h2>
    <p className="astra-social-muted">{t("No pudimos cargar las notas de Astra.")}</p>
  </section>;
  if (!data) return <section className="astra-social" aria-busy="true" aria-labelledby="astra-social-heading">
    <h2 id="astra-social-heading">{t("En Astra")}</h2>
    <div className="astra-skeleton" style={{ height: 64, borderRadius: 14 }} />
  </section>;

  return <section className="astra-social" aria-labelledby="astra-social-heading">
    <h2 id="astra-social-heading">{t("En Astra")}</h2>
    <div className="astra-social-score">
      {data.average != null ? <>
        <b>★ {fmt(data.average)}</b>
        <span>{t(data.count === 1 ? "Nota media de {count} persona en Astra" : "Nota media de {count} personas en Astra", { count: data.count })}</span>
      </> : <span>{t("Aún nadie la puntuó en Astra.")}</span>}
    </div>

    <h3>{t("Tus amigos")}</h3>
    {data.friends.length === 0
      ? <p className="astra-social-muted">{t("Ninguno de tus amigos la ha puntuado o comentado todavía.")}</p>
      : <ul className="astra-social-friends">
        {data.friends.map(friend => <li key={friend.id}>
          <span className="astra-social-avatar" aria-hidden="true">{initials(friend.display_name)}</span>
          <div className="astra-social-body">
            <div className="astra-social-who"><strong>{friend.display_name}</strong><span>@{friend.username}</span></div>
            {friend.score != null && <div className="astra-social-stars"><StarRow value={friend.score} size={15} label={t("Nota de {name}: {score}", { name: friend.display_name, score: fmt(friend.score) })} /><span>{fmt(friend.score)}</span></div>}
            {friend.review && <p className="astra-social-review">{friend.review}</p>}
          </div>
        </li>)}
      </ul>}

    <h3><label htmlFor={`astra-review-${titleId}`}>{t("Tu comentario")}</label></h3>
    <textarea id={`astra-review-${titleId}`} className="astra-social-input" maxLength={1000} rows={3} value={text}
      placeholder={t("¿Qué te pareció? Tus amigos lo verán.")} onChange={event => { setDraft(event.target.value); setNotice(""); }} />
    <div className="astra-social-actions">
      <span className="astra-social-muted" aria-live="polite">{t(notice)}</span>
      <button type="button" className="astra-sheet-primary astra-pressable" disabled={saving || text.trim() === mine.trim()} onClick={() => void save()}>
        {t(saving ? "Guardando…" : mine && !text.trim() ? "Borrar comentario" : "Guardar comentario")}
      </button>
    </div>
  </section>;
}
