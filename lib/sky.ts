// Cielo dinámico según la hora local. Lo usan el login y el modal de
// novedades para que ambos muestren exactamente la misma fase y posición
// del sol/la luna.

export type SkyPhase = "day" | "dusk" | "night";

export type Sky = {
  phase: SkyPhase;
  position: { left: number; top: number };
};

const MINUTES_IN_DAY = 24 * 60;
const DAY_START = 6 * 60;
const DUSK_START = 17 * 60;
const NIGHT_START = 19 * 60 + 30;

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

export function arcPosition(progress: number) {
  return {
    left: -6 + progress * 106,
    top: -4 + (1 - Math.sin(progress * Math.PI)) * 26,
  };
}

export function skyForTime(date: Date): Sky {
  const minutes = date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;

  if (minutes >= DAY_START && minutes < DUSK_START) {
    return {
      phase: "day",
      position: arcPosition(clamp((minutes - DAY_START) / (NIGHT_START - DAY_START))),
    };
  }

  if (minutes >= DUSK_START && minutes < NIGHT_START) {
    return {
      phase: "dusk",
      position: arcPosition(clamp((minutes - DAY_START) / (NIGHT_START - DAY_START))),
    };
  }

  const nightMinutes = (minutes - NIGHT_START + MINUTES_IN_DAY) % MINUTES_IN_DAY;
  return {
    phase: "night",
    position: arcPosition(clamp(nightMinutes / (DAY_START + MINUTES_IN_DAY - NIGHT_START))),
  };
}
