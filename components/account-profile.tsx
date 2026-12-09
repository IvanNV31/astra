"use client";

import { personalAverage, selectPersonalTitles, type PersonalTitle } from "@/lib/personal-collection";
import { usePersonalCollection } from "./personal-collection";
import { useDesktopRail } from "./home-dashboard";
import { Modal } from "./ui";
import { useState } from "react";
import { OwnAvatar, ProfileForm } from "./profile-editor";
import { AuthShell } from "./auth-shell";
import loginStyles from "./login.module.css";

// Perfil propio: versión compacta en móvil y de dos columnas en PC.
// Lo social (amigos, seguidores, reseñas) queda fuera de la entrega.
const BANNER = "linear-gradient(120deg, var(--accent), var(--coral) 58%, var(--amber))";
const TYPE_LABEL = { movie: "Películas", series: "Series", anime: "Animes" } as const;
const fmt = (value: number) => value.toFixed(1).replace(".", ",").replace(",0", "");

const GearIcon = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
  <circle cx="12" cy="12" r="3" />
</svg>;
const ViewsIcon = () => <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>;

function ProfilePoster({ title }: { title: PersonalTitle }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <span className="astra-profile-poster">{title.posterUrl ? <img src={title.posterUrl} alt="" /> : <span>{title.name}</span>}</span>;
}

export function AccountProfile({ name, username, onSettings, onViews, onOpenFavorites, onOpenTitle }: {
  name: string; username: string; onSettings(): void; onViews(): void; onOpenFavorites(): void; onOpenTitle(): void;
}) {
  const desktop = useDesktopRail();
  const [editing, setEditing] = useState(false);
  const editor = editing && <Modal title="Editar perfil básico" onClose={() => setEditing(false)}><ProfileForm avatar /></Modal>;
  const { state } = usePersonalCollection();
  const rated = new Set(state.ratings.map(row => row.title_id));
  const favoriteIds = new Set(state.favorites.map(row => row.title_id));
  const ratedTitles = selectPersonalTitles(state, rated, "", "all", "rating");
  const favorites = selectPersonalTitles(state, favoriteIds, "", "all", "recent");
  const scores = ratedTitles.map(title => personalAverage(state.ratings.filter(row => row.title_id === title.id)) ?? 0).filter(Boolean);
  const average = scores.length ? scores.reduce((sum, value) => sum + value, 0) / scores.length : null;
  const best = ratedTitles[0] ?? null;
  const typeStats = (["movie", "series", "anime"] as const).map(type => {
    const group = ratedTitles.filter(title => title.mediaType === type);
    const values = group.map(title => personalAverage(state.ratings.filter(row => row.title_id === title.id)) ?? 0).filter(Boolean);
    return { type, count: group.length, avg: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null };
  }).filter(entry => entry.count > 0);
  const topType = [...typeStats].sort((a, b) => b.count - a.count)[0] ?? null;
  const slots = Array.from({ length: Math.max(0, 4 - Math.min(4, favorites.length)) });
  const actions = <>
    <button type="button" className={desktop ? "px-icon-btn astra-pressable" : "pm-glass"} onClick={onViews} title="Vistas" aria-label="Vistas"><ViewsIcon /></button>
    <button type="button" className={desktop ? "px-icon-btn astra-pressable" : "pm-glass"} onClick={onSettings} title="Opciones" aria-label="Opciones"><GearIcon /></button>
  </>;
  const year = <section className="pm-sec">
    <div className="pm-head"><h2>Tu año en Astra</h2></div>
    {ratedTitles.length === 0 ? <p className="pm-empty">Puntúa tu primer título para ver tu año aquí.</p> : <div className="pm-year">
      <div className="pm-nums">
        <div><b>{ratedTitles.length}</b><span>Títulos vistos</span></div>
        <div><b style={{ color: "var(--star, var(--accent))" }}>{average == null ? "—" : `★ ${fmt(average)}`}</b><span>Nota media</span></div>
        <div><b>{topType ? TYPE_LABEL[topType.type] : "—"}</b><span>Tipo top</span></div>
      </div>
      {best && <button type="button" className="pm-best" onClick={onOpenTitle}>
        <span className="pm-best-poster" style={{ width: 40 }}><ProfilePoster title={best} /></span>
        <span className="pm-best-copy"><span>Mejor puntuada</span><b>{best.name}</b></span>
        <span className="pm-stars">★ {fmt(personalAverage(state.ratings.filter(row => row.title_id === best.id)) ?? 0)}</span>
      </button>}
      {typeStats.some(entry => entry.avg != null) && <>
        <p className="pm-label">Promedio por tipo</p>
        <div className="pm-chips">{typeStats.filter(entry => entry.avg != null).map(entry =>
          <span key={entry.type}>{TYPE_LABEL[entry.type]} <b>★ {fmt(entry.avg ?? 0)}</b></span>)}</div>
      </>}
    </div>}
  </section>;

  if (!desktop) return <section className="pm-profile account-profile" aria-label="Mi perfil">
    <div className="pm-banner" style={{ background: BANNER }}><div className="pm-top">{actions}</div></div>
    <div className="pm-id">
      <span className="pm-avatar-wrap"><span className="pm-avatar"><OwnAvatar name={name} className="astra-avatar astra-own-avatar-mobile" /></span></span>
      <h1 className="pm-name" tabIndex={-1}>{name}</h1>
      <p className="pm-user">@{username}</p>
    </div>
    <div className="pm-stats">
      <div><b>{rated.size}</b><span>Puntuadas</span></div>
      <button type="button" onClick={onOpenFavorites}><b>{favoriteIds.size}</b><span>Favoritas</span></button>
    </div>
    <div className="pm-btns pm-btns-single"><button type="button" onClick={() => setEditing(true)}>Editar perfil</button></div>
    <section className="pm-sec">
      <div className="pm-head"><h2>Favoritas</h2>{favoriteIds.size > 0 && <button type="button" onClick={onOpenFavorites}>Ver todas</button>}</div>
      <div className="pm-top4">
        {favorites.slice(0, 4).map(title => <button type="button" key={title.id} onClick={onOpenFavorites} aria-label={title.name}><ProfilePoster title={title} /></button>)}
        {slots.map((_, index) => <button type="button" key={`slot-${index}`} className="pm-slot" onClick={onOpenFavorites} aria-label="Marca favoritas para mostrarlas aquí.">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </button>)}
      </div>
    </section>
    {year}
    {editor}
  </section>;

  return <section className="px-profile account-profile" aria-label="Mi perfil">
    <section className="px-identity">
      <div className="px-cover" style={{ background: BANNER }} />
      <div className="px-top-actions">{actions}</div>
      <div className="px-avatar-row">
        <span className="px-avatar-ring"><OwnAvatar name={name} className="astra-avatar astra-own-avatar-desktop" /></span>
        <button type="button" onClick={() => setEditing(true)} className="px-edit astra-pressable">Editar perfil<span aria-hidden="true">↗</span></button>
      </div>
      <div className="px-bio">
        <h1 className="px-name" tabIndex={-1}>{name}</h1>
        <div className="px-handle">@{username}</div>
      </div>
      <div className="px-stats">
        <div className="px-stat"><span>{rated.size}</span><span>Puntuadas</span></div>
        <button type="button" className="px-stat astra-pressable" onClick={onOpenFavorites}><span>{favoriteIds.size}</span><span>Favoritas</span></button>
      </div>
    </section>
    <section className="px-section">
      <div className="px-section-head"><h2 className="px-section-title">Favoritas</h2>{favoriteIds.size > 0 && <button type="button" className="astra-pressable" onClick={onOpenFavorites}>Ver todas</button>}</div>
      {favorites.length ? <div className="px-favorites-row">{favorites.slice(0, 4).map(title => <button type="button" key={title.id} onClick={onOpenFavorites}>
        <ProfilePoster title={title} /><strong>{title.name}</strong></button>)}</div>
        : <p className="px-muted">Marca favoritas para mostrarlas aquí.</p>}
    </section>
    {year}
    {editor}
  </section>;
}

export function ProfileError({ message, onRetry, onSignOut }: { message: string; onRetry(): void; onSignOut(): void }) {
  return <AuthShell>
    <section className={loginStyles.form} aria-labelledby="profile-error-title">
      <h2 id="profile-error-title" tabIndex={-1} ref={node => node?.focus()}>No pudimos abrir tu perfil</h2>
      <p className={loginStyles.error} role="alert">{message}</p>
      <button type="button" className={loginStyles.primary} onClick={onRetry}>Reintentar perfil</button>
      <button type="button" className={loginStyles.secondary} onClick={onSignOut}>Cerrar sesión</button>
    </section>
  </AuthShell>;
}
