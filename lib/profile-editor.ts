import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "./database.types.ts";
import { shrinkImage } from "./image-shrink.ts";
import { cachedSignedUrl, rememberSignedUrls, SIGNED_SECONDS } from "./signed-media.ts";
// Rutas inmutables (UUID por subida): el navegador puede guardar la foto un año.
export const IMMUTABLE = "31536000";
const AVATAR_SIDE = 512;
const ownAvatar = (profile: OwnProfile) => profile.avatar_path ? cachedSignedUrl(profile.id, "avatars", profile.avatar_path) : null;
export type OwnProfile = Pick<Tables<"profiles">, "id" | "username" | "display_name" | "avatar_path">;
export type ProfileState = { profile: OwnProfile; avatarUrl: string | null; busy: boolean; error: string; notice: string };
export function profileValues(name: string, username: string) {
  const values = { name: name.trim(), username: username.trim().replace(/^@/, "").toLowerCase() };
  return Array.from(values.name).length >= 1 && Array.from(values.name).length <= 40 && /^[a-z0-9_]{3,20}$/.test(values.username) ? values : null;
}
export async function validateAvatar(file: Pick<File,"size" | "type" | "arrayBuffer">, tooLarge = "El avatar debe pesar como máximo 2 MiB."): Promise<string | null> {
  if (file.size < 1 || file.size > 2097152) return tooLarge;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const png = [137,80,78,71,13,10,26,10].every((value,index) => bytes[index] === value);
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const webp = String.fromCharCode(...bytes.slice(0,4)) === "RIFF" && String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
  return (file.type === "image/png" && png) || (file.type === "image/jpeg" && jpeg) || (file.type === "image/webp" && webp) ? null : "Elige una imagen PNG, JPEG o WebP válida.";
}
export class ProfileEditorController {
  private state: ProfileState;
  private epoch = 0;
  private readEpoch = 0;
  private listeners = new Set<() => void>();
  private shared: SupabaseClient<Database>; private scoped: (token: string) => SupabaseClient<Database>; private activate: (profile: OwnProfile) => void;
  constructor(initial: OwnProfile,shared: SupabaseClient<Database>,scoped: (token: string) => SupabaseClient<Database>,activate: (profile: OwnProfile) => void) {
    this.shared=shared; this.scoped=scoped; this.activate=activate;
    this.state = { profile: initial, avatarUrl: ownAvatar(initial), busy: false, error: "", notice: "" };
  }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener); };
  private emit(change: Partial<ProfileState>) { this.state = { ...this.state, ...change }; this.listeners.forEach(listener => listener()); }
  private async client(ticket: number) {
    const auth = await this.shared.auth.getSession();
    if (ticket !== this.epoch || auth.error || auth.data.session?.user.id !== this.state.profile.id) throw new Error("account_changed");
    return this.scoped(auth.data.session.access_token);
  }
  async refresh() {
    const ticket = this.epoch,readTicket=++this.readEpoch;
    try {
      const client = await this.client(ticket);
      const result = await client.from("profiles").select("id,username,display_name,avatar_path").eq("id",this.state.profile.id).single();
      if (ticket !== this.epoch || readTicket !== this.readEpoch) return false;
      if (result.error || !result.data) throw new Error("unavailable");
      const path = result.data.avatar_path;
      let avatarUrl = ownAvatar(result.data);
      if (path && !avatarUrl) {
        const signed = await client.storage.from("avatars").createSignedUrl(path,SIGNED_SECONDS);
        avatarUrl = signed?.data?.signedUrl ?? null;
        if (avatarUrl) rememberSignedUrls(result.data.id,"avatars",[{ path, url: avatarUrl }]);
      }
      if (ticket !== this.epoch || readTicket !== this.readEpoch) return false;
      this.emit({ profile: result.data, avatarUrl,error:"" }); this.activate(result.data); return true;
    } catch { if (ticket === this.epoch) this.emit({ error: "No pudimos actualizar tu perfil. Reintenta para comprobar los datos guardados." }); return false; }
  }
  async save(name: string, username: string, avatar: File | "remove" | null = null) {
    if (this.state.busy) return false;
    const values = profileValues(name,username);
    if (!values) { this.emit({ error: "Escribe un nombre de 1 a 40 caracteres y un @usuario de 3 a 20 letras, números o guion bajo." }); return false; }
    const ticket = this.epoch;
    ++this.readEpoch;
    this.emit({ busy: true, error: "", notice: "" });
    let upload: string | null = null;
    let client: SupabaseClient<Database> | null = null;
    const previous = this.state.profile.avatar_path;
    try {
      if (avatar && avatar !== "remove") {
        const error = await validateAvatar(avatar); if (error) { this.emit({ error }); return false; }
        avatar = await shrinkImage(avatar, AVATAR_SIDE);
      }
      client = await this.client(ticket);
      if (avatar && avatar !== "remove") {
        const extension = avatar.type === "image/png" ? "png" : avatar.type === "image/jpeg" ? "jpg" : "webp";
        upload = `${this.state.profile.id}/${crypto.randomUUID()}.${extension}`;
        const result = await client.storage.from("avatars").upload(upload,avatar,{ contentType: avatar.type, upsert: false, cacheControl: IMMUTABLE });
        if (result.error) throw new Error("upload_failed");
      }
      if (ticket !== this.epoch) return false;
      const result = await client.rpc("update_own_profile",{ p_name: values.name,p_username: values.username,
        p_change_avatar: avatar !== null,...(upload ? {p_avatar:upload} : {}) });
      if (ticket !== this.epoch) return false;
      if (result.error) {
        if (upload && ["23505","22023","42501"].includes(result.error.code)) await client.storage.from("avatars").remove([upload]);
        throw new Error(result.error.code === "23505" ? "username_occupied" : "save_failed");
      }
      if (!await this.refresh()) return false;
      if (ticket !== this.epoch) return false;
      if (previous && avatar !== null && this.state.profile.avatar_path !== previous) await client.storage.from("avatars").remove([previous]);
      this.emit({ notice: "Perfil guardado" }); return true;
    } catch (error) {
      if (ticket === this.epoch) this.emit({ error: error instanceof Error && error.message === "username_occupied" ? "Ese @usuario ya está ocupado. Elige otro."
        : error instanceof Error && error.message === "upload_failed" ? "No pudimos subir el avatar. Tus datos guardados siguen disponibles; inténtalo de nuevo."
          : "No pudimos confirmar el guardado. Reintenta la lectura del perfil antes de volver a guardar." });
      return false;
    } finally { if (ticket === this.epoch) this.emit({ busy: false }); }
  }
  dispose() { this.epoch++; this.state = { ...this.state, avatarUrl: null }; }
}
