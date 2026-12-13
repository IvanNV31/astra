"use client";

import { useEffect, useState, type ReactNode } from "react";
import { skyForTime, type Sky } from "@/lib/sky";
import { LanguageToggle, useT } from "./i18n";
import styles from "./login.module.css";

/** Fondo de la pantalla de acceso: cielo según la hora, nubes, estrellas y la marca. */
export function AuthShell({ children }: { children: ReactNode }) {
  const [sky, setSky] = useState<Sky | null>(null);
  const { t } = useT();
  useEffect(() => {
    const update = () => setSky(skyForTime(new Date()));
    const first = window.setTimeout(update, 0);
    let interval: number | undefined;
    const timeout = window.setTimeout(() => { update(); interval = window.setInterval(update, 60_000); }, 60_050 - (Date.now() % 60_000));
    return () => { window.clearTimeout(first); window.clearTimeout(timeout); if (interval) window.clearInterval(interval); };
  }, []);
  const current = sky ?? { phase: "day" as const, position: { left: 50, top: -4 } };
  const position = { left: `${current.position.left}%`, top: `${current.position.top}%` };
  return <main data-sky={current.phase} data-sky-ready={sky !== null} className={`${styles.login} ${styles[current.phase]}`}>
    <div className={styles.sun} style={current.phase === "night" ? undefined : position} aria-hidden="true" />
    <div className={styles.moon} style={current.phase === "night" ? position : undefined} aria-hidden="true" />
    <div className={styles.clouds} aria-hidden="true"><i /><i /><i /></div>
    <div className={styles.stars} aria-hidden="true">
      {[[9, 10], [20, 25], [31, 6], [45, 20], [60, 8], [74, 24], [87, 12], [15, 40], [82, 41], [68, 34]].map(([left, top], index) =>
        <i key={`${left}-${top}`} style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${index * 0.31}s` }} />)}
    </div>
    <div className={styles.topbar}>
      <button type="button" onClick={() => window.location.reload()} className={styles.reload}>{t("Recargar")}</button>
      <div className={styles.language}><LanguageToggle variant="login" /></div>
    </div>
    <div className={styles.content}>
      <header className={styles.brand}>
        <div className={styles.logo}>
          <div className="astra-logo-img" role="img" aria-label="Astra" style={{ backgroundImage: 'url("/astra-logo-2.2.png")' }} />
        </div>
        <h1>Astra</h1>
        <p>{t("Tu registro de películas, series y anime.")}</p>
      </header>
      {children}
    </div>
  </main>;
}
