"use client";

import { useEffect, useSyncExternalStore } from "react";
import { browserPwa, type PwaController, type PwaSnapshot } from "@/lib/pwa";

const SERVER: PwaSnapshot = { supported: false, online: true, installed: false, canPrompt: false, updateReady: false, platform: "desktop" };
const noop = () => () => {};

export function usePwa(): { pwa: PwaController | null; state: PwaSnapshot } {
  const pwa = browserPwa();
  const state = useSyncExternalStore(pwa?.subscribe ?? noop, pwa?.getSnapshot ?? (() => SERVER), () => SERVER);
  return { pwa, state };
}

/** Avisos globales: sin conexión (explícito) y versión nueva lista para activar. */
export function PwaStatus() {
  const { pwa, state } = usePwa();
  useEffect(() => {
    if (!pwa) return;
    const stop = pwa.start();
    const visible = () => { if (document.visibilityState === "visible") void pwa.checkForUpdate(); };
    document.addEventListener("visibilitychange", visible);
    return () => { stop(); document.removeEventListener("visibilitychange", visible); };
  }, [pwa]);
  return <>
    {!state.online && <div className="astra-pwa-banner" data-kind="offline" role="status">
      <strong>Sin conexión</strong>
      <span>Iniciar sesión, buscar, puntuar, listas, recomendaciones y calendario necesitan conexión. No se guarda nada hasta recuperarla.</span>
    </div>}
    {state.updateReady && <div className="astra-pwa-banner" data-kind="update" role="status">
      <span>Hay una versión nueva de Astra.</span>
      <button type="button" onClick={() => pwa?.applyUpdate()}>Actualizar</button>
    </div>}
  </>;
}
