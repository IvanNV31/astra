// AST-059: amigos, comentarios y nota general de Astra. Todo pasa por funciones de la base
// que comprueban la sesión y la amistad; el cliente nunca lee filas ajenas directamente.
import type { CatalogTitle } from "../supabase/functions/_shared/catalog-contract.ts";
import { getSupabaseClient } from "./supabase-client";

export type FriendStatus = "accepted" | "incoming" | "outgoing";
export interface Friend { id: string; username: string; display_name: string; status: FriendStatus; rated: number | null; since: string }
export interface FriendTitle { id: string; item: CatalogTitle; score: number | null; review: string | null; updated_at: string | null }
export interface FriendRatings { profile: { id: string; username: string; display_name: string } | null; titles: FriendTitle[] }
export interface FriendOpinion { id: string; username: string; display_name: string; score: number | null; review: string | null; updated_at: string | null }
export interface TitleSocial { average: number | null; count: number; mine: string | null; friends: FriendOpinion[] }

export class SocialError extends Error {}

function client() {
  const value = getSupabaseClient();
  if (!value) throw new SocialError("No hay conexión con tu cuenta.");
  return value;
}
function message(error: { message?: string } | null | undefined, fallback: string) {
  const text = error?.message ?? "";
  if (text.includes("friend_not_found")) return "No encontramos a nadie con ese @usuario.";
  if (text.includes("friend_self")) return "No puedes agregarte a ti.";
  if (text.includes("friend_forbidden")) return "Solo puedes ver las notas de tus amigos.";
  if (text.includes("review_too_long")) return "El comentario puede tener hasta 1000 caracteres.";
  return fallback;
}

export async function loadFriends(): Promise<Friend[]> {
  const { data, error } = await client().rpc("get_friends");
  if (error) throw new SocialError(message(error, "No pudimos cargar tus amigos."));
  return Array.isArray(data) ? data as unknown as Friend[] : [];
}
export async function requestFriend(username: string): Promise<"pending" | "accepted"> {
  const { data, error } = await client().rpc("request_friend", { p_username: username });
  if (error) throw new SocialError(message(error, "No pudimos enviar la solicitud."));
  return data === "accepted" ? "accepted" : "pending";
}
export async function respondFriend(id: string, accept: boolean) {
  const { error } = await client().rpc("respond_friend", { p_user: id, p_accept: accept });
  if (error) throw new SocialError(message(error, "No pudimos responder la solicitud."));
}
export async function removeFriend(id: string) {
  const { error } = await client().rpc("remove_friend", { p_user: id });
  if (error) throw new SocialError(message(error, "No pudimos quitar a esta persona."));
}
export async function loadFriendRatings(id: string): Promise<FriendRatings> {
  const { data, error } = await client().rpc("get_friend_ratings", { p_user: id });
  if (error) throw new SocialError(message(error, "No pudimos cargar sus notas."));
  const value = (data ?? {}) as unknown as Partial<FriendRatings>;
  return { profile: value.profile ?? null, titles: Array.isArray(value.titles) ? value.titles : [] };
}
export async function loadTitleSocial(titleId: string): Promise<TitleSocial> {
  const { data, error } = await client().rpc("get_title_social", { p_title: titleId });
  if (error) throw new SocialError(message(error, "No pudimos cargar las notas de Astra."));
  const value = (data ?? {}) as Partial<TitleSocial>;
  return { average: typeof value.average === "number" ? value.average : value.average == null ? null : Number(value.average),
    count: Number(value.count ?? 0), mine: value.mine ?? null, friends: Array.isArray(value.friends) ? value.friends : [] };
}
export async function saveReview(titleId: string, body: string) {
  const { error } = await client().rpc("save_review", { p_title: titleId, p_body: body });
  if (error) throw new SocialError(message(error, "No pudimos guardar tu comentario."));
}

// Búsqueda de personas para agregar (nombre o @usuario, mínimo 2 caracteres).
export type PersonRelation = "none" | FriendStatus;
export interface PersonResult { id: string; username: string; display_name: string; status: PersonRelation }
export async function searchPeople(query: string): Promise<PersonResult[]> {
  if (query.trim().replace(/^@/, "").length < 2) return [];
  const { data, error } = await client().rpc("search_people", { p_query: query });
  if (error) throw new SocialError(message(error, "No pudimos buscar personas."));
  return Array.isArray(data) ? data as unknown as PersonResult[] : [];
}
export async function requestFriendById(id: string): Promise<"pending" | "accepted"> {
  const { data, error } = await client().rpc("request_friend_by_id", { p_user: id });
  if (error) throw new SocialError(message(error, "No pudimos enviar la solicitud."));
  return data === "accepted" ? "accepted" : "pending";
}

// Estado compartido de amistades: lo leen el perfil, la pantalla de amigos y la campana,
// así una solicitud aceptada en un sitio se refleja en todos sin otra consulta.
type FriendsSnapshot = { status: "idle" | "loading" | "ready" | "error"; friends: Friend[] };
let snapshot: FriendsSnapshot = { status: "idle", friends: [] };
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();
function publish(next: FriendsSnapshot) { snapshot = next; listeners.forEach(listener => listener()); }
export const friendsStore = {
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  getSnapshot: () => snapshot,
  ensure() { if (snapshot.status === "idle") void friendsStore.refresh(); },
  refresh(): Promise<void> {
    if (pending) return pending;
    if (snapshot.status !== "ready") publish({ ...snapshot, status: "loading" });
    pending = loadFriends().then(friends => publish({ status: "ready", friends }))
      .catch(() => publish({ status: "error", friends: snapshot.friends }))
      .finally(() => { pending = null; });
    return pending;
  },
  // Al cerrar sesión no se conservan amistades de otra cuenta.
  reset() { pending = null; publish({ status: "idle", friends: [] }); },
};
