"use client";

import { useState } from "react";
import type { InstallPlatform } from "@/lib/pwa";
import { usePwa } from "./pwa-status";
import { useT } from "./i18n";

// SYS-02 · Guía de instalación: prompt del navegador cuando existe, pasos manuales por
// plataforma y estado instalado. Ninguna función depende de instalar la app.
const STEPS: Record<InstallPlatform, { label: string; steps: string[] }> = {
  ios: { label: "iPhone y iPad", steps: ["Abre Astra en Safari.", "Toca Compartir (el cuadrado con la flecha).", "Elige «Añadir a pantalla de inicio» y confirma con «Añadir»."] },
  android: { label: "Android", steps: ["Abre Astra en Chrome.", "Toca el menú ⋮ de la esquina superior.", "Elige «Instalar aplicación» o «Añadir a pantalla de inicio»."] },
  desktop: { label: "Escritorio", steps: ["Abre Astra en Chrome o Edge.", "Pulsa el icono de instalar en la barra de direcciones (o el menú ⋮ › «Instalar Astra»).", "Confirma con «Instalar». En Safari para Mac: Archivo › «Añadir al Dock»."] },
};
const ORDER: InstallPlatform[] = ["ios", "android", "desktop"];

export function InstallGuide() {
  const { pwa, state } = usePwa();
  const { t } = useT();
  const [tab, setTab] = useState<InstallPlatform | null>(null);
  const [result, setResult] = useState("");
  const active = tab ?? state.platform;
  if (state.installed) return <div className="astra-install" data-state="installed">
    <p role="status"><strong>{t("Astra está instalada.")}</strong> {t("La abres desde tu pantalla de inicio o tus aplicaciones, como cualquier otra app.")}</p>
  </div>;
  return <div className="astra-install">
    {state.canPrompt ? <>
      <p>{t("Tu navegador permite instalar Astra directamente.")}</p>
      <button type="button" className="astra-sheet-primary astra-pressable" onClick={async () => {
        const outcome = await pwa?.promptInstall();
        setResult(outcome === "dismissed" ? t("Instalación cancelada. Puedes volver a intentarlo más tarde desde el menú del navegador.") : "");
      }}>{t("Instalar Astra")}</button>
    </> : <p>{t(state.supported ? "Instálala desde el menú de tu navegador:" : "La instalación requiere abrir Astra por HTTPS en un navegador compatible. Estos son los pasos:")}</p>}
    {result && <p role="status" className="form-hint">{result}</p>}
    <div className="astra-install-tabs" role="tablist" aria-label={t("Plataforma")}>
      {ORDER.map(id => <button key={id} type="button" role="tab" id={`install-tab-${id}`} aria-controls="install-panel" aria-selected={active === id}
        tabIndex={active === id ? 0 : -1} onClick={() => setTab(id)}
        onKeyDown={event => {
          if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
          const next = ORDER[(ORDER.indexOf(active) + (event.key === "ArrowRight" ? 1 : ORDER.length - 1)) % ORDER.length];
          setTab(next); document.getElementById(`install-tab-${next}`)?.focus();
        }}>{t(STEPS[id].label)}</button>)}
    </div>
    <div id="install-panel" role="tabpanel" aria-labelledby={`install-tab-${active}`} ><ol className="astra-install-steps">
      {STEPS[active].steps.map(step => <li key={step}>{t(step)}</li>)}
    </ol></div>
    <p className="form-hint">{t("Sin conexión, Astra abre su interfaz guardada; tus datos y el catálogo siempre se consultan en línea.")}</p>
  </div>;
}
