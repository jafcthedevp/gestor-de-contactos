import "server-only";
import { fieldErrorsFromZod } from "@/lib/field-errors";
import { loginAttemptKey } from "@/lib/login-attempt-key";
import { err, type Result } from "@/lib/result";
import { verifyPassword } from "@/server/password";
import { loginLimiter } from "@/server/rate-limit";
import type { AccountDTO } from "./dto";
import { findAccount, findPasswordCheck, replaceUserPhones, updateEmailClosingOtherSessions } from "./repository";
import { changeEmailSchema, changePhonesSchema } from "./schema";

/**
 * "Mi cuenta" (R16). El límite de escrituras (§7) lo aplica la Server Action antes de llamar aquí,
 * igual que en contactos; este servicio aplica el límite de contraseñas (§6), que es otro.
 */

const VALIDATION_MESSAGE = "Revisa los campos marcados";

export const ACCOUNT_MESSAGES = {
  SAME_EMAIL: "Ese ya es tu correo",
  CONTRASENA_INCORRECTA: "Contraseña incorrecta",
  // Spec §7: mismo mensaje genérico que el login.
  DEMASIADOS_INTENTOS: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.",
} as const;

export async function getAccount(userId: string): Promise<AccountDTO | null> {
  return findAccount(userId);
}

export type ChangeEmailError = "VALIDACION" | "DEMASIADOS_INTENTOS" | "CONTRASENA_INCORRECTA" | "EMAIL_DUPLICADO";

/**
 * R16 / spec §6: cambia el correo si la contraseña actual es correcta y cierra las demás sesiones.
 * Los fallos de contraseña cuentan en el MISMO contador que el login (correo actual + IP): una
 * sesión abierta no da intentos extra. Con la pareja bloqueada no se verifica la contraseña.
 * La contraseña se verifica antes de intentar guardar: sin ella no se puede averiguar qué correos
 * existen (EMAIL_DUPLICADO).
 */
export async function changeEmail(
  input: unknown,
  userId: string,
  currentSessionId: string,
  ip: string,
): Promise<Result<void, ChangeEmailError>> {
  const parsed = changeEmailSchema.safeParse(input);
  if (!parsed.success) return err("VALIDACION", VALIDATION_MESSAGE, fieldErrorsFromZod(parsed.error));
  const { email, currentPassword } = parsed.data;

  const account = await findPasswordCheck(userId);
  // La acción ya pasó requireUser(): que el usuario no exista es un error inesperado.
  if (account === null) throw new Error("user_not_found");

  if (email === account.email) {
    return err("VALIDACION", VALIDATION_MESSAGE, { email: [ACCOUNT_MESSAGES.SAME_EMAIL] });
  }

  const key = loginAttemptKey(account.email, ip);
  if (loginLimiter.isBlocked(key)) {
    return err("DEMASIADOS_INTENTOS", ACCOUNT_MESSAGES.DEMASIADOS_INTENTOS);
  }
  if (!(await verifyPassword(account.passwordHash, currentPassword))) {
    loginLimiter.registerFailure(key);
    return err("CONTRASENA_INCORRECTA", ACCOUNT_MESSAGES.CONTRASENA_INCORRECTA, {
      currentPassword: [ACCOUNT_MESSAGES.CONTRASENA_INCORRECTA],
    });
  }
  // Spec §7: una contraseña correcta reinicia el contador, igual que un login correcto.
  loginLimiter.reset(key);

  return updateEmailClosingOtherSessions(userId, email, currentSessionId);
}

export type ChangePhonesError = "VALIDACION" | "MOVIL_REQUERIDO" | "TELEFONO_DUPLICADO";

/** R16: deja los móviles indicados (0 a 2, el primero es el principal). No pide contraseña. */
export async function changePhones(input: unknown, userId: string): Promise<Result<void, ChangePhonesError>> {
  const parsed = changePhonesSchema.safeParse(input);
  if (!parsed.success) return err("VALIDACION", VALIDATION_MESSAGE, fieldErrorsFromZod(parsed.error));
  return replaceUserPhones(userId, parsed.data.phones);
}
