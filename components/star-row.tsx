"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useT } from "./i18n";

// Fila de estrellas: medias estrellas, arrastre con el puntero y flechas del teclado.
// Astra guarda notas de 1 a 5, así que la mínima elegible es 1.
const STAR = "m12 2.2 2.95 5.98 6.6.96-4.77 4.65 1.12 6.57L12 17.25l-5.9 3.11 1.13-6.57-4.77-4.65 6.59-.96z";
const MIN = 1;

export function StarRow({ value, size, onPick, label, disabled = false }: {
  value: number; size: number; onPick?: (value: number) => void; label?: string; disabled?: boolean;
}) {
  const { t, locale } = useT();
  label ??= t("Puntuación");
  const gap = size >= 30 ? 6 : size > 20 ? 3 : 2;
  const [preview, setPreview] = useState<number | null>(null);
  const pointer = useRef<number | null>(null);
  const initial = useRef<number | null>(null);
  const moved = useRef(false);
  const interactive = !!onPick && !disabled;
  const shown = preview ?? value;
  const fromPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const position = Math.max(0, Math.min(bounds.width, event.clientX - bounds.left));
    return Math.max(MIN, Math.min(5, Math.round((position / bounds.width) * 10) / 2));
  };
  const stop = (event: ReactPointerEvent<HTMLDivElement>) => event.stopPropagation();

  return <div className="astra-star-row" role={onPick ? "slider" : undefined} tabIndex={onPick ? 0 : undefined}
    aria-label={onPick ? label : undefined} aria-hidden={onPick ? undefined : true} aria-disabled={onPick && disabled ? true : undefined}
    aria-valuemin={onPick ? MIN : undefined} aria-valuemax={onPick ? 5 : undefined} aria-valuenow={onPick ? shown || undefined : undefined}
    aria-valuetext={onPick ? shown ? `${shown.toLocaleString(locale)} / 5` : t("Sin puntuar") : undefined}
    data-interactive={interactive || undefined}
    style={{ gap, width: size * 5 + gap * 4 }}
    onPointerDown={interactive ? event => {
      if (event.button !== 0) return;
      stop(event);
      pointer.current = event.pointerId; initial.current = value; moved.current = false;
      event.currentTarget.setPointerCapture(event.pointerId);
      setPreview(fromPointer(event));
    } : undefined}
    onPointerMove={interactive ? event => {
      if (pointer.current !== event.pointerId) return;
      stop(event);
      const next = fromPointer(event);
      if (next !== initial.current) moved.current = true;
      setPreview(next);
    } : undefined}
    onPointerUp={interactive ? event => {
      if (pointer.current !== event.pointerId) return;
      stop(event);
      const next = fromPointer(event);
      const start = initial.current;
      pointer.current = null; initial.current = null; setPreview(null);
      // Un toque sobre la nota actual la quita; arrastrar y volver al inicio no cambia nada.
      if (!moved.current || next !== start) onPick!(next);
    } : undefined}
    onPointerCancel={interactive ? event => {
      if (pointer.current !== event.pointerId) return;
      stop(event); pointer.current = null; initial.current = null; moved.current = false; setPreview(null);
    } : undefined}
    onClick={interactive ? event => event.stopPropagation() : undefined}
    onKeyDown={interactive ? event => {
      const next = event.key === "ArrowLeft" || event.key === "ArrowDown" ? (value <= MIN ? value : value - 0.5)
        : event.key === "ArrowRight" || event.key === "ArrowUp" ? Math.min(5, Math.max(MIN, value + 0.5))
          : event.key === "Home" ? MIN : event.key === "End" ? 5 : null;
      if (next == null || next === value) return;
      event.preventDefault(); event.stopPropagation();
      onPick!(next);
    } : undefined}>
    {[1, 2, 3, 4, 5].map(index => {
      const fill = Math.max(0, Math.min(1, shown - (index - 1)));
      return <div key={index} className="astra-star" style={{ maxWidth: size }}>
        <svg width="100%" height="100%" viewBox="0 0 24 24" aria-hidden="true"><path fill="var(--star-off)" d={STAR} /></svg>
        {fill > 0 && <span aria-hidden="true" style={{ width: `${fill * 100}%` }}>
          <svg width="100%" height="100%" viewBox="0 0 24 24" preserveAspectRatio="xMinYMid meet" style={{ width: `${100 / fill}%` }}><path fill="var(--amber)" d={STAR} /></svg>
        </span>}
      </div>;
    })}
  </div>;
}
