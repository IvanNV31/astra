"use client";

// AST-059: avatar con iniciales y color estable por persona (las fotos de perfil son privadas).
export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? "").join("") || "·";
}
// Color estable por persona para distinguir avatares sin foto.
const TONES = ["var(--accent)", "var(--coral, #e0735a)", "var(--amber-deep, #b7791f)", "#5b7fd6", "#3f9b7a", "#9a5bd0"];
function tone(id: string) { let hash = 0; for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0; return TONES[hash % TONES.length]; }

export function PersonAvatar({ id, name, size = 40 }: { id: string; name: string; size?: number }) {
  const color = tone(id);
  return <span className="astra-person-avatar" aria-hidden="true"
    style={{ width: size, height: size, fontSize: Math.round(size * .36), color, background: `color-mix(in srgb, ${color} 16%, var(--surface))` }}>{initials(name)}</span>;
}
