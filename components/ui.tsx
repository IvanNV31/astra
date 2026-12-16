"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useT } from "./i18n";
import { posterSize, type PosterSize } from "@/lib/poster-size";

export function Modal({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { t } = useT();
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      dialog?.close();
      queueMicrotask(() => {
        // Restaura el foco también cuando la hoja se abrió sobre otro diálogo (p. ej. la ficha).
        const remaining = document.querySelector("dialog[open]");
        if (!remaining || (opener && remaining.contains(opener))) {
          if (opener?.isConnected) opener.focus({ preventScroll: true });
          else if (document.activeElement === document.body) document.querySelector<HTMLElement>("#main-content h1")?.focus({ preventScroll: true });
        }
      });
    };
  }, []);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [title]);
  return <dialog ref={ref} className={`astra-sheet${wide ? " astra-sheet-wide" : ""}`} aria-label={title}
    onKeyDown={event => {
      if (event.key !== "Tab") return;
      const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button,a[href],input,select,textarea,[tabindex]"))
        .filter(element => element.tabIndex >= 0 && !element.matches(":disabled") && element.getClientRects().length > 0);
      const active = document.activeElement;
      if (!controls.length) { event.preventDefault(); heading.current?.focus(); }
      else if (event.shiftKey && (active === controls[0] || !controls.includes(active as HTMLElement))) {
        event.preventDefault(); controls.at(-1)?.focus();
      } else if (!event.shiftKey && active === controls.at(-1)) {
        event.preventDefault(); controls[0].focus();
      }
    }}
    onCancel={e => { e.preventDefault(); e.stopPropagation(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="astra-sheet-handle" aria-hidden="true"><span /></div>
    <header className="astra-sheet-header"><h2 tabIndex={-1} ref={heading}>{title}</h2><button type="button" className="astra-sheet-close" aria-label={t("Cerrar")} onClick={onClose}>×</button></header>
    <div className="astra-sheet-body">{children}</div>
  </dialog>;
}

export function LoadingState({ label, cards = 0, className = "" }: { label?: string; cards?: number; className?: string }) {
  const { t } = useT();
  label ??= t("Cargando…");
  // Como Astra original: sin texto visible. El spinner (o el esqueleto de tarjetas) ocupa el espacio
  // de lo que llega, y la etiqueta solo la anuncian los lectores de pantalla.
  return <div className={`loading-state ${className}`} role="status" aria-live="polite" aria-busy="true">
    <span className="sr-only">{label}</span>
    {cards === 0 && <span className="astra-loading-block"><span className="astra-spinner" style={{ "--spinner-size": "22px" } as CSSProperties} aria-hidden="true" /></span>}
    {cards > 0 && <section className="astra-grid astra-skeleton-grid" aria-hidden="true">{Array.from({ length: cards }, (_, index) => <div key={index} className="astra-skeleton-card">
      <div className="astra-skeleton" style={{ borderRadius: 12, aspectRatio: "2 / 3", width: "100%" }} />
      <div className="astra-skeleton" style={{ borderRadius: 12, height: 14, marginTop: 12, width: "80%" }} />
      <div className="astra-skeleton" style={{ borderRadius: 12, height: 12, marginTop: 8, width: "56%" }} />
    </div>)}</section>}
  </div>;
}

/** Estado vacío. */
export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return <div className="astra-empty-box"><h3>{title}</h3><p>{text}</p>{action && <div className="astra-empty-action">{action}</div>}</div>;
}

const initials = (title: string) => title.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]?.toUpperCase() ?? "").join("") || "?";
/** Póster: imagen a sangre o franjas con iniciales. */
export function PosterFill({ url: source, title, eager = false, size = "w342" }: { url: string | null; title: string; eager?: boolean; size?: PosterSize }) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = posterSize(source, size);
  if (!url || failed === url) return <div className="astra-poster-fallback"><span>{initials(title)}</span></div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="astra-poster-img" src={url} alt={title} loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setFailed(url)} />;
}

/** Avatar sin foto: degradado de acento y la inicial. */
export function Avatar({ name, size }: { name: string; size: number }) {
  return <span className="astra-avatar" aria-hidden="true" style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}>{(name.trim() || "?").slice(0, 1).toUpperCase()}</span>;
}

/** Volver: botón de icono como en Tus listas del original. El destino queda en el nombre accesible y el tooltip. */
export function BackButton({ label, onClick, className = "" }: { label: string; onClick(): void; className?: string }) {
  return <button type="button" className={`astra-pressable astra-back-btn ${className}`} onClick={onClick} aria-label={label} title={label}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
  </button>;
}
