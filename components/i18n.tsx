"use client";

import { useCallback, useSyncExternalStore } from "react";
import { getDevicePreferences, getServerDevicePreferences, subscribeDevicePreferences, updateDevicePreferences, type Lang } from "@/lib/device-preferences";
import { translate, type Vars } from "@/lib/i18n";
import styles from "./lang-toggle.module.css";

/** Preferencias del dispositivo como estado de React. */
export function useDevicePreferences() {
  return useSyncExternalStore(subscribeDevicePreferences, getDevicePreferences, getServerDevicePreferences);
}

/** Traductor: el texto de origen es el español y se busca su versión en inglés. */
export function useT() {
  const { language } = useDevicePreferences();
  const t = useCallback((source: string, vars?: Vars) => translate(language, source, vars), [language]);
  return { t, lang: language, locale: language === "en" ? "en-US" : "es-ES", catalogLanguage: language === "en" ? "en-US" as const : "es-ES" as const };
}

export function LanguageToggle({ variant = "settings" }: { variant?: "settings" | "login" }) {
  const { lang, t } = useT();
  const set = (value: Lang) => updateDevicePreferences({ language: value });
  return <div className={`${styles.toggle} ${variant === "login" ? styles.login : ""}`} role="group" aria-label={t("Idioma")}>
    {(["en", "es"] as Lang[]).map(value => <button key={value} type="button" lang={value} aria-pressed={lang === value}
      className={`${styles.option} ${lang === value ? styles.active : ""}`} onClick={() => set(value)}>{value.toUpperCase()}</button>)}
  </div>;
}
