"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ListComparisonController, type ComparedTitle } from "@/lib/list-comparison";
import { personalScore } from "@/lib/personal-collection";
import { getSupabaseClient } from "@/lib/supabase-client";
import { usePersonalCollection } from "./personal-collection";
import { Modal, LoadingState, PosterFill } from "./ui";
import type { CatalogTitle } from "@/lib/catalog-client";
function CatalogPoster({ item }: { item: CatalogTitle; decorative?: boolean }) { return <div className="catalog-poster" aria-hidden="true"><PosterFill url={item.posterUrl} title={item.name} /></div>; }
export function ListComparison({ listId, showComparison }: { listId: string; showComparison: boolean }) {
  const { controller: collection,state: personal } = usePersonalCollection();
  const [controller] = useState(()=>new ListComparisonController(listId,collection.userId,getSupabaseClient()!,()=>void collection.refreshIfReady()));
  const state = useSyncExternalStore(controller.subscribe,controller.getSnapshot,controller.getSnapshot);
  const [opened,setOpened] = useState<ComparedTitle | null>(null);
  const [layout,setLayout] = useState<"posters" | "rows">("posters");
  const [query,setQuery] = useState("");
  const [kind,setKind] = useState("all");
  const [sort,setSort] = useState("title");
  useEffect(()=>controller.start(),[controller]);
  useEffect(()=>{ if (!personal.busy) void controller.refresh(); },[controller,personal.ratings,personal.busy]);
  const detail = state.detail;
  const title = opened && detail?.titles.find(row=>row.id===opened.id);
  const normalized = (text: string)=>text.normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("es");
  const titles = detail?.titles.filter(row=>normalized(row.item.name).includes(normalized(query)) && (kind==="all" || row.item.mediaType===kind))
    .sort((a,b)=>(sort==="average" ? (b.average ?? -1)-(a.average ?? -1) : sort==="difference" ? (b.difference ?? -1)-(a.difference ?? -1) : 0) || a.item.name.localeCompare(b.item.name,"es")) ?? [];
  return <section className="list-comparison" aria-label="Detalle y comparación de la lista">
    {state.status === "loading" && <LoadingState label="Cargando participantes y comparación…" cards={3} />}
    {state.error && <div><p role="alert">{state.error}</p><button className="button" onClick={()=>void controller.refresh()}>Reintentar comparación</button></div>}
    {detail && <>
      <div className="list-detail-cover" aria-hidden="true">{detail.titles.slice(0,3).map(title=><CatalogPoster key={title.id} item={title.item} decorative />)}</div>
      <p>Propietario: <strong>@{detail.participants.find(person=>person.role==="owner")?.username}</strong> · Tu acceso: {detail.role==="owner" ? "Propietario" : detail.role==="editor" ? "Edición" : "Lectura"}</p>
      <div className="list-participants" role="group" aria-label="Participantes activos">{detail.participants.map(person=><span key={person.id}>{person.name} <small>@{person.username}</small></span>)}</div>
      <p role="status" className="form-hint">{state.live==="connected" ? "Comparación actualizada en vivo" : state.live==="connecting" ? "Conectando actualizaciones…" : "Las actualizaciones en vivo no están disponibles. Puedes actualizar manualmente."}</p>
      {showComparison && <>
      <h2>Opiniones de la lista</h2>
      <div className="detail-actions"><button className="button" onClick={()=>void controller.refresh()}>Actualizar comparación</button>
        <div role="group" aria-label="Vista de comparación"><button className="button" aria-pressed={layout==="posters"} onClick={()=>setLayout("posters")}>Pósters</button><button className="button" aria-pressed={layout==="rows"} onClick={()=>setLayout("rows")}>Filas</button></div></div>
      <label className="field">Buscar en comparación<input value={query} onChange={event=>setQuery(event.target.value)} /></label>
      <div className="comparison-controls"><label>Tipo de comparación<select value={kind} onChange={event=>setKind(event.target.value)}><option value="all">Todos</option><option value="movie">Películas</option><option value="series">Series</option><option value="anime">Anime</option></select></label>
        <label>Ordenar comparación<select value={sort} onChange={event=>setSort(event.target.value)}><option value="title">Título</option><option value="average">Promedio</option><option value="difference">Mayor diferencia</option></select></label></div>
      {!detail.titles.length ? <p>Esta lista aún no tiene títulos para comparar.</p> : !titles.length ? <p>No hay títulos con estos filtros.</p> : <div className={layout==="posters" ? "title-grid" : "comparison-rows"}>{titles.map(row=><article className="comparison-title" key={row.id}>
        <CatalogPoster item={row.item} decorative /><div><h3>{row.item.name}</h3><p>Promedio: {personalScore(row.average)}</p>
          <p>{row.rated_count===0 ? "Nadie ha puntuado" : row.rated_count===1 ? "Falta otra opinión para comparar" : `Diferencia: ${row.difference!.toLocaleString("es",{minimumFractionDigits:1,maximumFractionDigits:1})}${row.difference===0 ? " · Unanimidad" : ""}`}</p>
          <button className="button" onClick={()=>setOpened(row)}>Comparar {row.item.name}</button></div>
      </article>)}</div>}
      </>}
    </>}
    {title && detail && <Modal title={`Comparar ${title.item.name}`} onClose={()=>setOpened(null)}>
      <p>Promedio: {personalScore(title.average)}</p><p>{title.rated_count<2 ? title.rated_count===0 ? "Nadie ha puntuado" : "Falta otra opinión para comparar" : `Diferencia: ${title.difference!.toLocaleString("es",{minimumFractionDigits:1,maximumFractionDigits:1})}${title.difference===0 ? " · Unanimidad" : ""}`}</p>
      <ul className="list-members">{detail.participants.map(person=><li key={person.id}><strong>{person.name} (@{person.username})</strong><span>{personalScore(title.opinions.find(opinion=>opinion.user_id===person.id)?.score ?? null)}</span></li>)}</ul>
      <p className="form-hint">Cada participante aporta una opinión. En series y anime se promedian primero sus temporadas puntuadas.</p>
    </Modal>}
  </section>;
}
