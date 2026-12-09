// Animación de cambio de tema: un círculo del
// color del tema nuevo crece desde el punto tocado, el tema se aplica cuando ya
// cubre la pantalla y el círculo se desvanece.
export type ThemePoint = { x: number; y: number };

export function runThemeWipe(dark: boolean, point: ThemePoint | null, apply: () => void) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    || document.documentElement.dataset.astraReduceMotion === "true";
  if (reduce || !document.body) { apply(); return; }
  const width = window.innerWidth || document.documentElement.clientWidth || 1;
  const height = window.innerHeight || document.documentElement.clientHeight || 1;
  const cx = point?.x ?? width - 42;
  const cy = point?.y ?? 42;
  const size = Math.ceil(Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy)) * 2) + 4;
  const wipe = document.createElement("div");
  wipe.className = "astra-theme-wipe";
  Object.assign(wipe.style, {
    left: `${cx}px`, top: `${cy}px`, width: `${size}px`, height: `${size}px`,
    marginLeft: `${-size / 2}px`, marginTop: `${-size / 2}px`, background: dark ? "#0B0A20" : "#FBF3EC",
  });
  document.body.querySelectorAll(".astra-theme-wipe").forEach(node => node.remove());
  document.body.appendChild(wipe);
  window.setTimeout(apply, 430);
  window.setTimeout(() => { wipe.style.transition = "opacity 260ms ease-out"; wipe.style.opacity = "0"; }, 460);
  window.setTimeout(() => wipe.remove(), 760);
}
