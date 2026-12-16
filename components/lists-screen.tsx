"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { PersonalSnapshot, PersonalTitle } from "@/lib/personal-collection";
import { useDesktopRail } from "./home-dashboard";
import { ComparisonSheet, PosterRatings, peopleFor, useListComparison } from "./list-comparison";
import styles from "./lists-overlay.module.css";
import { useT } from "./i18n";
import { usePrefetchDetail } from "./title-detail";
import { getSupabaseClient } from "@/lib/supabase-client";
import { coverTone } from "@/lib/cover-tone";
import { cachedSignedUrl, rememberSignedUrls, SIGNED_SECONDS } from "@/lib/signed-media";
import { posterSize } from "@/lib/poster-size";

// Hub de listas y ficha de una lista.
// Sin foto de portada se usa el degradado por defecto con el mosaico de pósters.
export const DEFAULT_COVER = "linear-gradient(135deg, #E5322B, #FF6F3C)";
const TYPE_LABEL = { movie: "Película", series: "Serie", anime: "Anime" } as const;

const listIconPaths = {
  back: "m14 6-6 6 6 6",
  add: "M12 5v14M5 12h14",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  edit: "m14 5 5 5M4 20l5-1 11-11a1.4 1.4 0 0 0 0-2l-2-2a1.4 1.4 0 0 0-2 0L5 15l-1 5Z",
  search: "M16 16l4 4M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  heart: "M20.8 8.8c0 4.7-8.8 9.8-8.8 9.8S3.2 13.5 3.2 8.8a4.7 4.7 0 0 1 8.8-2.3 4.7 4.7 0 0 1 8.8 2.3Z",
  bookmark: "M6 4h12v16l-6-4-6 4Z",
  tv: "M3 5h18v12H3zM9 21h6",
  film: "M4 4h16v16H4zM8 4v16M16 4v16M4 9h4m8 0h4M4 15h4m8 0h4",
  close: "m6 6 12 12M18 6 6 18",
  share: "M16 8a3 3 0 1 0 0-.01M8 15a3 3 0 1 0 0-.01M16 22a3 3 0 1 0 0-.01M10.6 13.5l2.8-1.6M10.6 16.5l2.8 1.6",
  users: "M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM21 20v-1a4 4 0 0 0-3-3.9M15.5 4.1a3.5 3.5 0 0 1 0 6.8",
};
export function ListIcon({ name }: { name: keyof typeof listIconPaths }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={name === "more" ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={listIconPaths[name]} /></svg>;
}
type T = ReturnType<typeof useT>["t"];
const count = (value: number, t: T) => t(value === 1 ? "{count} título" : "{count} títulos", { count: value });
const LIST_IDEAS = ["Maratón de finde", "Para ver en pareja", "Clásicos pendientes"];

// Portadas privadas: URL firmadas por ruta, cacheadas por cuenta (ver signed-media) y pedidas
// todas las de la pantalla en una sola petición.
export function useListCovers(owner: string, paths: (string | null | undefined)[]) {
  const wanted = [...new Set(paths.filter((path): path is string => !!path))].sort();
  const key = wanted.join("|");
  const [, setVersion] = useState(0);
  useEffect(() => {
    const missing = key ? key.split("|").filter(path => !cachedSignedUrl(owner, "list-covers", path)) : [];
    const client = getSupabaseClient();
    if (!missing.length || !client) return;
    let alive = true;
    void client.storage.from("list-covers").createSignedUrls(missing, SIGNED_SECONDS).then(({ data }) => {
      rememberSignedUrls(owner, "list-covers", (data ?? []).flatMap(row => row.path && row.signedUrl ? [{ path: row.path, url: row.signedUrl }] : []));
      if (alive) setVersion(version => version + 1);
    });
    return () => { alive = false; };
  }, [key, owner]);
  return (path: string | null | undefined) => path ? cachedSignedUrl(owner, "list-covers", path) : null;
}

// Color dominante de la portada para teñir la cabecera, como un álbum. Se calcula una vez
// por imagen (sin el token de la URL firmada) y, si la imagen no permite leer píxeles, se
// queda el degradado por defecto.
const tones = new Map<string, string | null>();
export function useCoverTone(url: string | null | undefined) {
  const key = url?.split("?")[0] ?? "";
  const [found, setFound] = useState<{ key: string; tone: string | null } | null>(null);
  useEffect(() => {
    if (!url || tones.has(key)) return;
    let alive = true;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    const settle = (tone: string | null) => { tones.set(key, tone); if (alive) setFound({ key, tone }); };
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas"); canvas.width = canvas.height = 32;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return settle(null);
        context.drawImage(image, 0, 0, 32, 32);
        settle(coverTone(context.getImageData(0, 0, 32, 32).data));
      } catch { settle(null); }
    };
    image.onerror = () => settle(null);
    image.src = url;
    return () => { alive = false; };
  }, [key, url]);
  return key ? tones.get(key) ?? (found?.key === key ? found.tone : null) : null;
}

export function CoverArt({ name, posters, photo }: { name: string; posters: string[]; photo?: string | null }) {
  /* eslint-disable @next/next/no-img-element */
  if (photo) return <span className={styles.coverArt} data-art="photo" aria-hidden="true"><img src={photo} alt="" decoding="async" fetchPriority="high" /></span>;
  if (posters.length >= 4) return <span className={styles.coverArt} data-art="mosaic" aria-hidden="true">
    {posters.slice(0, 4).map((url, index) => <span key={index}><img src={posterSize(url, "w185")} alt="" decoding="async" /></span>)}
  </span>;
  if (posters.length > 0) return <span className={styles.coverArt} data-art="single" aria-hidden="true"><img src={posterSize(posters[0], "w342")} alt="" decoding="async" /></span>;
  /* eslint-enable @next/next/no-img-element */
  const initial = Array.from(name.trim())[0]?.toLocaleUpperCase() ?? "";
  return <span className={styles.coverArt} data-art="initial" aria-hidden="true">{initial ? <b>{initial}</b> : <ListIcon name="film" />}</span>;
}

function ListPoster({ title }: { title: PersonalTitle }) {
  return <span className="astra-list-poster">{title.posterUrl
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={posterSize(title.posterUrl, "w342")} alt="" draggable={false} loading="lazy" decoding="async" />
    : <span className={styles.listPosterFallback}><ListIcon name={title.mediaType === "movie" ? "film" : "tv"} /></span>}</span>;
}

type ListRow = PersonalSnapshot["lists"][number];
type Common = { state: PersonalSnapshot; userId: string; titlesFor: (listId: string) => PersonalTitle[] };

export function ListsHub({ state, userId, titlesFor, counts, disabled, invitations, onCreate, onOpenList, onOpenSystem }: Common & {
  counts: { favoritas: number; "por-ver": number; viendo: number }; disabled: boolean; invitations?: ReactNode;
  onCreate(name?: string): void; onOpenList(id: string): void; onOpenSystem(view: "favoritas" | "por-ver" | "viendo"): void;
}) {
  const mobile = !useDesktopRail();
  const { t } = useT();
  const own = state.lists.filter(row => row.owner_id === userId);
  const shared = state.lists.filter(row => row.owner_id !== userId);
  const cover = useListCovers(userId, state.lists.map(row => row.cover_path));
  return <section aria-label={t("Tus listas")} className={styles.pageEnter}>
    <header className={styles.libraryHeader}>
      <div><h1 tabIndex={-1}>{t("Tus listas")}</h1></div>
      <button type="button" onClick={() => onCreate()} disabled={disabled} aria-label={t("Nueva lista")} title={t("Nueva lista")}
        className={`${styles.listIconButton} ${styles.listAdd}`}><ListIcon name="add" /></button>
    </header>
    <div className={styles.hubBody}>
      <nav className={styles.systemLists} aria-label={t("Listas de la colección")}>
        <button type="button" onClick={() => onOpenSystem("favoritas")}>
          <span className={styles.favoriteShortcut}><ListIcon name="heart" /></span><strong>{t("Favoritas")}</strong><small>{counts.favoritas}</small>
        </button>
        <button type="button" onClick={() => onOpenSystem("por-ver")}>
          <span className={styles.watchlistShortcut}><ListIcon name="bookmark" /></span><strong>{t("Por ver")}</strong><small>{counts["por-ver"]}</small>
        </button>
      </nav>
      {invitations}
      {[{ id: "mine", title: t("Mis listas"), entries: own }, { id: "shared", title: t("Compartidas conmigo"), entries: shared }]
        .filter(({ entries }) => entries.length > 0).map(({ id, title, entries }) =>
          <section key={id} className={styles.hubSection} aria-labelledby={`lists-${id}-heading`}>
            <h3 id={`lists-${id}-heading`}>{title}</h3>
            <div className={styles.libraryGrid}>{entries.map(list => {
              const titles = titlesFor(list.id);
              const role = state.memberships.find(member => member.list_id === list.id)?.role;
              const access = id === "shared" ? t(role === "editor" ? "Edición" : "Lectura") : "";
              return <button key={list.id} type="button" onClick={() => onOpenList(list.id)} className={`${styles.libraryCard} ${styles.interactive}`}>
                <span className={styles.shelfArtwork} style={{ background: DEFAULT_COVER }} aria-hidden="true">
                  <CoverArt name={list.name} posters={titles.flatMap(title => title.posterUrl ? [title.posterUrl] : [])} photo={cover(list.cover_path)} />
                </span>
                <strong>{list.name}</strong>
                {mobile ? <small>{count(titles.length, t)}{access ? ` · ${access}` : ""}</small> : access && <small>{access}</small>}
              </button>;
            })}</div>
          </section>)}
      {state.lists.length === 0 && !mobile && <p className="astra-lists-empty">{t("Crea una lista para agrupar los títulos que quieras guardar juntos.")}</p>}
      {state.lists.length === 0 && <div className={styles.emptyMobile}>
        <span className={styles.emptyMobileIcon} aria-hidden="true"><ListIcon name="add" /></span>
        <strong>{t("Crea tu primera lista")}</strong>
        <p>{t("Crea una lista para agrupar los títulos que quieras guardar juntos.")}</p>
        <small>{t("Empieza con una idea")}</small>
        <div className={styles.emptyIdeas}>
          {LIST_IDEAS.map(idea => <button key={idea} type="button" disabled={disabled} onClick={() => onCreate(t(idea))}>+ {t(idea)}</button>)}
        </div>
      </div>}
    </div>
  </section>;
}

export function ListDetail({ list, state, userId, titlesFor, score, disabled, onBack, onEdit, onOpenTitle, onAddTitles, onShare, onRemoveTitle }: Common & {
  list: ListRow; score: (id: string) => number | null; disabled: boolean;
  onBack(): void; onEdit(): void; onOpenTitle(title: PersonalTitle): void;
  onAddTitles(): void; onShare(): void; onRemoveTitle(title: PersonalTitle): void;
}) {
  const { state: shared } = useListComparison(list.id);
  const [rating, setRating] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const { t } = useT();
  const prefetch = usePrefetchDetail();
  const searchButton = useRef<HTMLButtonElement>(null);
  const actions = useRef<HTMLDetailsElement>(null);
  const titles = titlesFor(list.id);
  const owner = list.owner_id === userId;
  const role = state.memberships.find(member => member.list_id === list.id)?.role;
  const canEdit = owner || role === "editor";
  const needle = query.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es").trim();
  const visible = titles.filter(title => title.name.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es").includes(needle));
  const posters = titles.flatMap(title => title.posterUrl ? [title.posterUrl] : []);
  const closeSearch = () => { setSearchOpen(false); setQuery(""); searchButton.current?.focus(); };
  const fmt = (value: number) => value.toFixed(1).replace(".", ",").replace(",0", "");
  const compared = shared.detail && shared.detail.participants.length > 1 ? shared.detail : null;
  const comparedTitle = (id: string) => compared?.titles.find(row => row.id === id) ?? null;
  const opened = rating ? comparedTitle(rating) : null;
  const photo = useListCovers(userId, [list.cover_path])(list.cover_path);
  const tone = useCoverTone(photo ?? posterSize(posters[0], posters.length >= 4 ? "w185" : "w342"));

  return <section aria-label={list.name} className={styles.pageEnter}>
    <header className={styles.listHeading} data-search={searchOpen} data-comparison={!!compared} data-tone={tone ? "" : undefined}
      style={tone ? { "--cover-tone": tone } as CSSProperties : undefined}>
      <span className={styles.coverAmbient} aria-hidden="true" style={{ background: tone
        ? `linear-gradient(180deg, ${tone}, color-mix(in srgb, ${tone} 60%, transparent) 55%, transparent)`
        : photo ? `center / cover no-repeat url("${photo}")` : DEFAULT_COVER }} />
      <div className={styles.listTopbar}>
        <button type="button" onClick={onBack} className={styles.listIconButton} aria-label={t("Volver a tus listas")} title={t("Volver")}><ListIcon name="back" /></button>
        {titles.length > 0 && <div className={styles.listSearch} data-open={searchOpen}>
          <button type="button" ref={searchButton} className={styles.listSearchTrigger} aria-label={t("Buscar en esta lista…")} aria-expanded={searchOpen}
            aria-controls={searchOpen ? "astra-list-search" : undefined}
            onClick={() => { if (!searchOpen) setSearchOpen(true); else searchRef.current?.focus(); }}><ListIcon name="search" /></button>
          {searchOpen && <input type="search" id="astra-list-search" ref={searchRef} autoFocus value={query} onChange={event => setQuery(event.target.value)}
            placeholder={t("Buscar en esta lista…")} aria-label={t("Buscar en esta lista")}
            onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); closeSearch(); } }} />}
          {searchOpen && <button type="button" className={styles.listSearchClose} aria-label={t("Cerrar búsqueda")} onClick={closeSearch}><ListIcon name="close" /></button>}
        </div>}
        {canEdit && <div className={styles.listActions}>
          <button type="button" className={`${styles.listIconButton} ${styles.listAdd}`} disabled={disabled} onClick={onAddTitles}
            aria-label={t("Añadir títulos")} title={t("Añadir títulos")}><ListIcon name="add" /></button>
          {owner && <button type="button" className={styles.listIconButton} disabled={disabled} onClick={onShare}
            aria-label={t("Compartir y gestionar acceso")} title={t("Compartir y gestionar acceso")}><ListIcon name="users" /></button>}
          {owner && <details ref={actions} className={styles.listMore}
            onKeyDown={event => {
              if (event.key !== "Escape" || !event.currentTarget.open) return;
              event.stopPropagation(); event.currentTarget.open = false; event.currentTarget.querySelector("summary")?.focus();
            }}>
            <summary className={styles.listIconButton} aria-label={t("Acciones de la lista")} title={t("Acciones de la lista")}><ListIcon name="more" /></summary>
            <div className={styles.listMenu}>
              <button type="button" disabled={disabled} onClick={() => { if (actions.current) actions.current.open = false; onEdit(); }}>
                <ListIcon name="edit" />{t("Editar lista")}
              </button>
            </div>
          </details>}
        </div>}
      </div>
      <div className={styles.listMasthead}>
        <div className={styles.albumCover} style={{ position: "relative", display: "grid", placeItems: "center", width: "var(--album-size, 176px)", height: "var(--album-size, 176px)", flex: "0 0 auto", overflow: "hidden", borderRadius: 16, color: "#fff", background: DEFAULT_COVER, boxShadow: "0 24px 48px -18px rgba(0,0,0,.5), 0 1px 0 rgba(255,255,255,.22) inset" }}>
          <CoverArt name={list.name} posters={posters} photo={photo} />
        </div>
        <div>
          <h1 tabIndex={-1}>{list.name}</h1>
          <small>{count(titles.length, t)}{compared ? ` · ${t("{count} personas", { count: compared.participants.length })}` : ""}{owner ? "" : ` · ${t("Lista compartida")} · ${t(role === "editor" ? "Edición" : "Lectura")}`}</small>
          {list.description && <p>{list.description}</p>}
        </div>
      </div>
    </header>
    {shared.error && <p className={styles.ratingsStatus} role="status">{t(shared.error)}</p>}
    {(titles.length === 0 ? <div className="astra-list-empty">
      <strong>{t("Esta lista está vacía")}</strong><p>{t(canEdit ? "Añade títulos con + o guárdalos desde su ficha." : "Aún no hay títulos en esta lista.")}</p>
    </div> : visible.length === 0 ? <p className="astra-list-empty"><strong>{t("No encontramos ese título")}</strong></p>
      : <div className={styles.collectionItems} data-view="posters">{visible.map(title => {
        const rating = score(title.id) ?? 0;
        const label = [title.name, title.year, t(TYPE_LABEL[title.mediaType]), rating > 0 ? `${fmt(rating)}/5` : null].filter(Boolean).join(" · ");
        const versus = comparedTitle(title.id);
        if (compared && versus) return <article key={title.id} className={styles.collectionItem}>
          <div className={styles.comparisonTile}>
            <div className={styles.comparisonArt}>
              <span className={styles.collectionArtwork} aria-hidden="true"><ListPoster title={title} /></span>
              <button type="button" className={`${styles.collectionTitle} ${styles.comparisonOpen}`} aria-label={`${t("Ver ficha de {name}", { name: title.name })}${title.year ? `, ${title.year}` : ""}`} onClick={() => onOpenTitle(title)} {...prefetch(title)}>
                <span className={styles.posterCaption} aria-hidden="true"><strong>{title.name}</strong>{title.year != null && <span className={styles.posterMeta}><span>{title.year}</span></span>}</span>
              </button>
              {canEdit && <button type="button" className="astra-list-remove" disabled={disabled} aria-label={t("Quitar de la lista: {name}", { name: title.name })}
                title={t("Quitar de la lista")} onClick={() => onRemoveTitle(title)}><ListIcon name="close" /></button>}
            </div>
            <PosterRatings title={versus} people={peopleFor(compared, versus)} viewerId={userId} onOpen={() => setRating(title.id)} />
          </div>
        </article>;
        return <article key={title.id} className={styles.collectionItem}>
          <div className={styles.collectionPoster}>
            <button type="button" className={styles.collectionTitle} aria-label={`${t("Ver ficha de {name}", { name: title.name })}. ${label}`} onClick={() => onOpenTitle(title)} {...prefetch(title)}>
              <span className={styles.collectionArtwork}><ListPoster title={title} /></span>
            </button>
            {canEdit && <button type="button" className="astra-list-remove" disabled={disabled} aria-label={t("Quitar de la lista: {name}", { name: title.name })}
              title={t("Quitar de la lista")} onClick={() => onRemoveTitle(title)}><ListIcon name="close" /></button>}
            <div className={styles.posterCaption}>
              <strong aria-hidden="true">{title.name}</strong>
              {(title.year != null || rating > 0) && <div className={styles.posterMeta}>
                <span aria-hidden="true">{title.year}</span>
                {rating > 0 && <span aria-hidden="true">★ {fmt(rating)}</span>}
              </div>}
            </div>
          </div>
        </article>;
      })}</div>)}
    {opened && compared && <ComparisonSheet title={opened} people={peopleFor(compared, opened)} viewerId={userId} onClose={() => setRating(null)} />}
  </section>;
}
