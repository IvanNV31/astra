"use client";
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Image from "next/image";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { getSupabaseClient } from "@/lib/supabase-client";
import { publicSupabaseConfig } from "@/lib/supabase-config";
import { activateAccount } from "@/lib/demo-store";
import { ProfileEditorController, profileValues, type OwnProfile } from "@/lib/profile-editor";
import { profileInitials } from "@/lib/profile-initials";
import { useT } from "./i18n";
const ProfileContext = createContext<ProfileEditorController | null>(null);
export function OwnProfileProvider({ initial, children }: { initial: OwnProfile; children: ReactNode }) {
  const [controller] = useState(() => new ProfileEditorController(initial,getSupabaseClient()!,token => {
    const config = publicSupabaseConfig(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)!;
    return createClient<Database>(config.url,config.publishableKey,{ accessToken: async () => token,
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input,init) => fetch(input,{...init,signal: init?.signal ? AbortSignal.any([init.signal,AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000)}) } });
  },profile => activateAccount({ id:profile.id,name:profile.display_name,username:profile.username })));
  useEffect(() => { void controller.refresh(); return () => controller.dispose(); },[controller]);
  return <ProfileContext.Provider value={controller}>{children}</ProfileContext.Provider>;
}
export function useOwnProfile() {
  const controller = useContext(ProfileContext); if (!controller) throw new Error("Verified profile required");
  const state = useSyncExternalStore(controller.subscribe,controller.getSnapshot,controller.getSnapshot); return { controller,state };
}
export function OwnAvatar({ name, className, decorative = false }: { name: string; className: string; decorative?: boolean }) {
  const { state } = useOwnProfile();
  const { t } = useT();
  const [failed,setFailed] = useState<string | null>(null);
  const show = state.avatarUrl && state.avatarUrl !== failed;
  return <span role="img" className={className} aria-hidden={decorative || undefined} aria-label={decorative ? undefined : t(show ? "Avatar de {name}" : "Iniciales de {name}", { name })}>
    {show ? <Image src={state.avatarUrl!} alt="" width={128} height={128} unoptimized onError={()=>setFailed(state.avatarUrl)} /> : profileInitials(name)}
  </span>;
}
const CameraIcon = () => <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13.5" r="3.5" /></svg>;

// Portada del perfil: se cambia o quita desde la propia portada, como el avatar.
// Acepta GIF animados; el resto se reduce antes de subir.
export function OwnBanner({ className, background }: { className: string; background: string }) {
  const { controller, state } = useOwnProfile();
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const show = state.bannerUrl && state.bannerUrl !== failed;
  const message = state.bannerBusy ? "Guardando portada…" : state.notice.startsWith("Portada") ? state.notice : "";
  return <div className={`${className} astra-own-banner`} style={{ background }}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {show && <img src={state.bannerUrl!} alt="" decoding="async" onError={() => setFailed(state.bannerUrl)} />}
    <div className="astra-banner-actions">
      <button type="button" className="astra-banner-button astra-pressable" disabled={state.bannerBusy} onClick={() => input.current?.click()}
        aria-label={t(show ? "Cambiar portada" : "Añadir portada")} title={t(show ? "Cambiar portada" : "Añadir portada")}><CameraIcon /><span>{t(show ? "Cambiar portada" : "Añadir portada")}</span></button>
      {show && <button type="button" className="astra-banner-button astra-pressable" disabled={state.bannerBusy} onClick={() => void controller.saveBanner("remove")}>{t("Quitar")}</button>}
    </div>
    <input ref={input} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" aria-label={t("Portada")}
      onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void controller.saveBanner(file); }} />
    <span className="astra-banner-status" role="status" aria-live="polite">{t(message)}</span>
    {state.error && !state.busy && /portada/i.test(state.error) && <span className="astra-banner-status" role="alert" data-error="true">{t(state.error)}</span>}
  </div>;
}
export function ProfileForm({ avatar = false }: { avatar?: boolean }) {
  const { controller,state } = useOwnProfile();
  const { t } = useT();
  const [name,setName] = useState(state.profile.display_name);
  const [username,setUsername] = useState(state.profile.username);
  const [file,setFile] = useState<File | "remove" | null>(null);
  const values=profileValues(name,username);
  const confirmed=values?.name===state.profile.display_name && values?.username===state.profile.username && file===null;
  return <form aria-label={t("Editar perfil")} aria-busy={state.busy} onSubmit={event => { event.preventDefault(); void controller.save(name,username,file).then(saved => { if (saved) setFile(null); }); }}>
    <fieldset disabled={state.busy} className="profile-fields">
      <label className="field">{t("Nombre")}<input autoComplete="name" required maxLength={40} value={name} onChange={event=>setName(event.target.value)} /></label>
      <label className="field">{t("Usuario")}<input autoComplete="username" autoCapitalize="none" required minLength={3} maxLength={20} value={username} onChange={event=>setUsername(event.target.value)} /></label>
      <p className="form-hint">{t("De 3 a 20 letras, números o guiones bajos. Se guarda en minúsculas.")}</p>
      {avatar && <><label className="field">{t("Avatar")}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={event=>setFile(event.target.files?.[0] ?? null)} /></label>
        <p className="form-hint">{t("PNG, JPEG o WebP hasta 2 MiB, o GIF hasta 5 MiB. Solo tu cuenta puede acceder al archivo.")}</p>
        {file && <p>{file === "remove" ? t("Se quitará el avatar al guardar.") : t("Seleccionado: {name}", { name: file.name })}</p>}
        {(state.profile.avatar_path || (file && file !== "remove")) && <button className="button" type="button" onClick={()=>setFile("remove")}>{t("Quitar avatar")}</button>}</>}
      <button className="button primary" disabled={!name.trim() || !username.trim()}>{t(state.busy ? "Guardando perfil…" : "Guardar perfil")}</button>
    </fieldset>
    {state.error && <div><p role="alert">{t(state.error)}</p><button className="button" type="button" disabled={state.busy} onClick={()=>void controller.refresh()}>{t("Reintentar lectura del perfil")}</button></div>}
    {state.notice && confirmed && <p role="status">{t(state.notice)}</p>}
  </form>;
}
