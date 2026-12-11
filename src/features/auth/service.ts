import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { err, ok, type Result } from "@/lib/result";
import { hashPassword, verifyPassword } from "@/server/password";
import { loginLimiter } from "@/server/rate-limit";
import { findLoginCandidate } from "./repository";
import { loginSchema } from "./schema";

export type LoginError = "VALIDACION" | "CREDENCIALES_INVALIDAS" | "DEMASIADOS_INTENTOS";

/** Spec §7: mensajes genéricos que no revelan si el correo existe. */
export const LOGIN_MESSAGES = {
  VALIDACION: "Revisa los datos del formulario.",
  CREDENCIALES_INVALIDAS: "Correo o contraseña incorrectos.",
  DEMASIADOS_INTENTOS: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.",
} as const satisfies Record<LoginError, string>;

/**
 * Hash de una contraseña aleatoria que nadie conoce. Si el correo no existe se verifica contra
 * él igual, para que la respuesta tarde lo mismo y el tiempo no revele qué correos existen.
 */
let dummyHash: Promise<string> | undefined;
function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword(randomBytes(32).toString("hex"));
  return dummyHash;
}

function limiterKey(email: string, ip: string): string {
  return JSON.stringify([email, ip]);
}

/**
 * Verifica credenciales (spec §6 y §7). No crea la sesión: eso escribe una cookie y le toca a la
 * Server Action. Los fallos cuentan igual exista o no el correo.
 */
export async function authenticate(
  input: unknown,
  ip: string,
): Promise<Result<{ readonly userId: string }, LoginError>> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return err("VALIDACION", LOGIN_MESSAGES.VALIDACION, z.flattenError(parsed.error).fieldErrors);
  }

  const { email, password } = parsed.data;
  const key = limiterKey(email, ip);
  if (loginLimiter.isBlocked(key)) {
    return err("DEMASIADOS_INTENTOS", LOGIN_MESSAGES.DEMASIADOS_INTENTOS);
  }

  const candidate = await findLoginCandidate(email);
  const passwordHash = candidate?.passwordHash ?? (await getDummyHash());
  const passwordMatches = await verifyPassword(passwordHash, password);

  if (candidate === null || !passwordMatches) {
    loginLimiter.registerFailure(key);
    return err("CREDENCIALES_INVALIDAS", LOGIN_MESSAGES.CREDENCIALES_INVALIDAS);
  }

  loginLimiter.reset(key);
  return ok({ userId: candidate.id });
}
