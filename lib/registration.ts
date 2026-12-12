import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export interface Registration { email: string; password: string; username: string; name: string }
export function validateRegistration(input: Registration): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()) || input.email.trim().length > 254)
    return "Escribe un correo válido.";
  if (input.password.length < 8 || input.password.length > 128)
    return "La contraseña debe tener entre 8 y 128 caracteres.";
  if (!/^[a-z0-9_]{3,20}$/.test(input.username))
    return "El @usuario debe tener de 3 a 20 letras minúsculas, números o guiones bajos.";
  if (!input.name.trim() || input.name.trim().length > 40)
    return "El nombre debe tener entre 1 y 40 caracteres.";
  return null;
}
export function registrationError(error: { code?: string; status?: number }): string {
  if (error.status === 429 || error.code === "over_email_send_rate_limit") return "Demasiados intentos. Espera un momento antes de volver a intentarlo.";
  if (error.code === "weak_password") return "La contraseña no cumple los requisitos. Elige una más segura.";
  if (error.code === "email_address_invalid" || error.code === "validation_failed") return "Revisa el correo y los datos del formulario.";
  if (error.code === "email_address_not_authorized") return "No podemos enviar la confirmación a este correo en este momento. Inténtalo más tarde.";
  if (error.code === "user_already_exists" || error.code === "email_exists") return "No se pudo registrar este correo. Intenta iniciar sesión.";
  if (error.code === "signup_disabled") return "El registro está desactivado en este momento.";
  return "No pudimos crear la cuenta. Comprueba tu conexión e inténtalo de nuevo.";
}
export const CHECK_EMAIL = "Revisa tu correo. Si el registro puede completarse, recibirás un código para confirmar tu cuenta. Si ya tienes una cuenta, inicia sesión.";
const occupied = "Ese @usuario ya está ocupado. Elige otro.";
export async function register(client: SupabaseClient<Database>, input: Registration, origin: string) {
  const invalid = validateRegistration(input);
  if (invalid) return { error: invalid };
  try {
    const available = await client.rpc("username_available", { candidate: input.username });
    if (available.error) return { error: "No pudimos comprobar el @usuario. Inténtalo de nuevo." };
    if (!available.data) return { error: occupied };
    const { data, error } = await client.auth.signUp({ email: input.email.trim(), password: input.password,
      options: { data: { username: input.username, display_name: input.name.trim() }, emailRedirectTo: `${origin}/` } });
    if (error) {
      // The database constraint wins a race after the availability check. GoTrue hides SQL details.
      if ((error.status ?? 0) >= 500) {
        const recheck = await client.rpc("username_available", { candidate: input.username });
        if (!recheck.error && recheck.data === false) return { error: occupied };
      }
      return { error: registrationError(error) };
    }
    return { confirmation: !data.session, error: null };
  } catch { return { error: "No pudimos conectar. Comprueba tu conexión e inténtalo de nuevo." }; }
}

export const normalizeConfirmationCode = (code: string) => code.replace(/[\s-]/g, "");
const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.trim().length <= 254;
export function confirmationError(error: { code?: string; status?: number }): string {
  if (error.status === 429 || error.code === "over_email_send_rate_limit") return "Demasiados intentos. Espera un momento antes de volver a intentarlo.";
  if (error.code === "otp_expired" || error.code === "access_denied" || error.status === 403) return "El código no es válido o ha caducado. Revisa el último correo o solicita otro código.";
  return "No pudimos comprobar el código. Comprueba tu conexión e inténtalo de nuevo.";
}
export async function confirmRegistration(client: Pick<SupabaseClient<Database>, "auth">, email: string, code: string) {
  if (!validEmail(email)) return { error: "Escribe un correo válido." };
  const token = normalizeConfirmationCode(code);
  if (!/^[0-9]{8}$/.test(token)) return { error: "Escribe el código de 8 dígitos." };
  try {
    const { data, error } = await client.auth.verifyOtp({ email: email.trim(), token, type: "email" });
    if (error) return { error: confirmationError(error) };
    if (!data.session) return { error: "No se pudo completar el acceso. Solicita otro código e inténtalo de nuevo." };
    return { error: null };
  } catch { return { error: "No pudimos conectar. Comprueba tu conexión e inténtalo de nuevo." }; }
}
export async function resendConfirmation(client: Pick<SupabaseClient<Database>, "auth">, email: string) {
  if (!validEmail(email)) return { error: "Escribe un correo válido." };
  try {
    const { error } = await client.auth.resend({ type: "signup", email: email.trim() });
    if (!error) return { error: null };
    if (error.status === 429 || error.code === "over_email_send_rate_limit" || error.code === "email_address_not_authorized") return { error: registrationError(error) };
    return { error: "No pudimos solicitar el código. Comprueba el correo e inténtalo de nuevo." };
  } catch { return { error: "No pudimos conectar. Comprueba tu conexión e inténtalo de nuevo." }; }
}
