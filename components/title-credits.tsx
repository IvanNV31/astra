"use client";

import { useState } from "react";
import type { CatalogCredits, CatalogCrewJob } from "@/supabase/functions/_shared/catalog-contract";
import { useT } from "./i18n";

// AST-058: reparto y equipo de la ficha, con foto cuando el proveedor la publica.
const JOB_LABELS: Record<CatalogCrewJob, string> = {
  creator: "Creación", director: "Dirección", writer: "Guion", original: "Obra original", music: "Música",
  photography: "Fotografía", producer: "Producción", editor: "Montaje", design: "Diseño de personajes",
};

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? "").join("");
}

function Photo({ url, name }: { url: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  // Exportación estática sin optimizador de imágenes: <img> con carga diferida, como el resto de pósters.
  return <span className="astra-credit-photo" aria-hidden="true">
    {url && !failed
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={url} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
      : <span>{initials(name)}</span>}
  </span>;
}

export function TitleCredits({ credits, anime }: { credits: CatalogCredits | undefined; anime: boolean }) {
  const { t } = useT();
  const cast = Array.isArray(credits?.cast) ? credits.cast : [];
  const crew = Array.isArray(credits?.crew) ? credits.crew : [];
  if (!cast.length && !crew.length) return null;
  return <>
    {cast.length > 0 && <section className="astra-detail-credits" aria-labelledby="astra-detail-cast-heading">
      <h2 id="astra-detail-cast-heading">{t(anime ? "Personajes" : "Reparto")}</h2>
      <ul className="astra-credit-row">
        {cast.map((member, index) => {
          const detail = anime ? member.person && t("Voz: {name}", { name: member.person }) : member.character;
          return <li key={`${member.name}-${index}`} className="astra-credit">
            <Photo url={member.photoUrl} name={member.name} />
            <strong>{member.name}</strong>
            {detail && <small>{detail}</small>}
          </li>;
        })}
      </ul>
    </section>}
    {crew.length > 0 && <section className="astra-detail-credits" aria-labelledby="astra-detail-crew-heading">
      <h2 id="astra-detail-crew-heading">{t("Equipo")}</h2>
      <ul className="astra-credit-row">
        {crew.map(member => <li key={member.name} className="astra-credit">
          <Photo url={member.photoUrl} name={member.name} />
          <strong>{member.name}</strong>
          <small>{member.jobs.map(job => t(JOB_LABELS[job] ?? job)).join(" · ")}</small>
        </li>)}
      </ul>
    </section>}
  </>;
}
