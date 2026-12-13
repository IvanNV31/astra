import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

type Client = Pick<SupabaseClient<Database>, "auth">;
export const RECOVERY_SENT = "Si existe una cuenta con ese correo, recibirás un código para recuperar tu contraseña. Revisa también spam.";
const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.trim().length <= 254;
function recoveryError(error: { code?: string; status?: number }) {
  if (error.status === 429 || error.code === "over_email_send_rate_limit") return "Demasiados intentos. Espera un momento antes de solicitar otro código.";
  return "No pudimos solicitar el código. Comprueba tu conexión e inténtalo de nuevo.";
}
export async function requestPasswordRecovery(client: Client, email: string) {
  if (!validEmail(email)) return { error: "Escribe un correo válido." };
  try {
    const { error } = await client.auth.resetPasswordForEmail(email.trim());
    return { error: error ? recoveryError(error) : null };
  } catch { return { error: "No pudimos conectar. Comprueba tu conexión e inténtalo de nuevo." }; }
}
export async function recoverPassword(client: Client, email: string, code: string, password: string, repeated: string) {
  if (!validEmail(email)) return { error: "Escribe un correo válido." };
  const token = code.replace(/[\s-]/g, "");
  if (!/^[0-9]{8}$/.test(token)) return { error: "Escribe el código de recuperación de 8 dígitos." };
  if (password.length < 8 || password.length > 128) return { error: "La contraseña debe tener entre 8 y 128 caracteres." };
  if (password !== repeated) return { error: "Las contraseñas no coinciden." };
  try {
    const { data, error } = await client.auth.verifyOtp({ email: email.trim(), token, type: "recovery" });
    if (error) {
      if (error.status === 429) return { error: "Demasiados intentos. Espera un momento e inténtalo de nuevo." };
      if (error.code === "otp_expired" || error.code === "access_denied" || error.status === 403)
        return { error: "El código no es válido o ha caducado. Solicita otro código de recuperación." };
      return { error: "No pudimos comprobar el código. Comprueba tu conexión e inténtalo de nuevo." };
    }
    if (!data.session || data.session.user.email?.toLowerCase() !== email.trim().toLowerCase())
      return { error: "No se pudo verificar la cuenta. Solicita otro código de recuperación." };
    const updated = await client.auth.updateUser({ password });
    if (updated.error) {
      if (updated.error.code === "same_password") return { error: "Elige una contraseña diferente y solicita otro código de recuperación." };
      if (updated.error.code === "weak_password") return { error: "Elige una contraseña más segura y solicita otro código de recuperación." };
      return { error: "No pudimos confirmar el cambio. Solicita otro código de recuperación e inténtalo de nuevo." };
    }
    if (!updated.data.user) return { error: "No pudimos confirmar el cambio. Solicita otro código de recuperación." };
    return { error: null };
  } catch { return { error: "No pudimos confirmar el cambio. Comprueba tu conexión y solicita otro código de recuperación." }; }
  finally {
    // Only the isolated recovery session: never sign out other devices on an unsuccessful attempt.
    await client.auth.signOut({ scope: "local" }).catch(() => undefined);
  }
}
