"use client";

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { useT } from "./i18n";

// Barra de búsqueda con historial reciente (styles/astra/search-bar.css).
export type SearchBarHandle = { focus(): void };

export const SearchBar = forwardRef<SearchBarHandle, {
  value: string; onChange(value: string): void; onSubmit?(value: string): void;
  history?: string[]; onClearHistory?(): void; placeholder: string; label?: string;
  invalid?: boolean; describedBy?: string; maxLength?: number; inputId?: string; clearLabel?: string;
}>(function SearchBar({ value, onChange, onSubmit, history = [], onClearHistory, placeholder, label, invalid, describedBy, maxLength, inputId, clearLabel }, ref) {
  const [open, setOpen] = useState(false);
  const { t } = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus() }));
  const showHistory = open && !value.trim() && history.length > 0;
  return <div className="astra-search" ref={rootRef}
    onFocus={() => setOpen(true)}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => {
      if (event.key === "Escape") { inputRef.current?.focus(); setOpen(false); }
      if (showHistory && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault();
        const items = Array.from(rootRef.current?.querySelectorAll<HTMLButtonElement>(".astra-search-recent") ?? []);
        const next = items.indexOf(document.activeElement as HTMLButtonElement) + (event.key === "ArrowDown" ? 1 : -1);
        if (next < 0 || next >= items.length) inputRef.current?.focus();
        else items[next].focus();
      }
    }}>
    <form className="astra-search-field" role="search" onSubmit={event => {
      event.preventDefault(); onSubmit?.(value); setOpen(false); inputRef.current?.blur();
    }}>
      <span className="astra-search-icon" aria-hidden="true">
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.4 4.4" /></svg>
      </span>
      <input ref={inputRef} id={inputId} type="search" value={value} onChange={event => onChange(event.target.value)} onClick={() => setOpen(true)}
        placeholder={placeholder} aria-label={label ?? placeholder} autoComplete="off" enterKeyHint="search"
        aria-invalid={invalid || undefined} aria-describedby={describedBy} maxLength={maxLength} />
      {value && <button type="button" className="astra-search-clear" aria-label={clearLabel ?? t("Limpiar búsqueda")} onClick={() => {
        onChange(""); inputRef.current?.focus(); setOpen(true);
      }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
      </button>}
    </form>
    {showHistory && <div className="astra-search-history">
      <div className="astra-search-history-heading"><span>{t("Búsquedas recientes")}</span>{onClearHistory && <button type="button" onClick={onClearHistory}>{t("Limpiar")}</button>}</div>
      {history.map(term => <button type="button" className="astra-search-recent" key={term} onClick={() => {
        onChange(term); onSubmit?.(term); inputRef.current?.focus(); setOpen(false);
      }}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="M12 7v5l3 2" /></svg>
        <span>{term}</span><span aria-hidden="true">↗</span>
      </button>)}
    </div>}
  </div>;
});
