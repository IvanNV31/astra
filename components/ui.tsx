"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X, Image as ImageIcon, LoaderCircle } from "lucide-react";
import { KIND_LABELS, type Title } from "@/lib/demo-data";

export function Poster({ title, small = false }: { title: Title; small?: boolean }) {
  return <span className={`poster tone-${title.id.length % 3}${small ? " poster-small" : ""}`} aria-hidden="true">
    <svg className="poster-cross" viewBox="0 0 200 300" preserveAspectRatio="none"><path d="M0 0 200 300M200 0 0 300" /></svg>
    <span className="poster-mark"><ImageIcon size={small ? 17 : 24} strokeWidth={1} /><span>{title.initials}</span></span>
    {!small && <span className="poster-caption">{KIND_LABELS[title.kind]}</span>}
  </span>;
}

export function Stars({ value, count = 5 }: { value: number; count?: number }) {
  return <span className="stars" aria-label={`${String(value).replace(".", ",")} de 5 estrellas`}>
    {Array.from({ length: count }, (_, i) => i + 1).map(n => <span key={n} className="star-unit" aria-hidden="true">☆<span style={{ width: `${Math.min(1, Math.max(0, value - n + 1)) * 100}%` }}>★</span></span>)}
  </span>;
}

export function RatingInput({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const id = useId();
  return <div className="rating-input"><div className="rating-buttons" role="group" aria-label={label}>
    {[1, 2, 3, 4, 5].map(n => <button type="button" key={n} aria-label={`Puntuar ${n} ${n === 1 ? "estrella" : "estrellas"}`} onClick={event => {
      const rect = event.currentTarget.getBoundingClientRect();
      onChange(event.detail && event.clientX - rect.left < rect.width / 2 ? Math.max(1, n - 0.5) : n);
    }}><Stars value={Math.max(0, Math.min(1, value - n + 1))} count={1} /></button>)}
    </div><label className="sr-only" htmlFor={id}>{label}: nota exacta</label>
    <select id={id} aria-label={`${label}: nota exacta`} value={value} onChange={e => onChange(Number(e.target.value))}>
      {[0, ...Array.from({ length: 9 }, (_, n) => 1 + n / 2)].map(score => <option key={score} value={score}>{score === 0 ? "Sin puntuar" : `${String(score).replace(".", ",")} / 5`}</option>)}
    </select>
  </div>;
}

export function Modal({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      dialog?.close();
      queueMicrotask(() => {
        if (!document.querySelector("dialog[open]")) {
          if (opener?.isConnected) opener.focus({ preventScroll: true });
          else if (document.activeElement === document.body) document.querySelector<HTMLElement>("#main-content h1")?.focus({ preventScroll: true });
        }
      });
    };
  }, []);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [title]);
  return <dialog ref={ref} className={`modal${wide ? " modal-wide" : ""}`} aria-label={title}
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
    onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="modal-inner"><header className="modal-heading"><h2 tabIndex={-1} ref={heading}>{title}</h2><button type="button" className="icon-button" aria-label="Cerrar" onClick={onClose}><X size={20} /></button></header>{children}</div>
  </dialog>;
}

export function LoadingState({ label = "Cargando…", cards = 0, className = "" }: { label?: string; cards?: number; className?: string }) {
  return <div className={`loading-state ${className}`} role="status" aria-live="polite">
    <span className="loading-label"><LoaderCircle className="auth-spinner" size={22} aria-hidden="true" />{label}</span>
    {cards > 0 && <div className="title-grid loading-posters" aria-hidden="true">{Array.from({ length: cards }, (_, index) => <span className="loading-poster" key={index} />)}</div>}
  </div>;
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return <div className="empty-state"><ImageIcon size={30} strokeWidth={1} /><h3>{title}</h3><p>{text}</p>{action}</div>;
}

export const formatRating = (value: number) => value ? String(value).replace(".", ",") : "—";
