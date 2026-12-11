import "server-only";
import { createFailureLimiter, type FailureLimiter } from "@/lib/failure-limiter";
import { MS_PER_MINUTE } from "@/lib/session-policy";
import { env } from "./env";

/**
 * Límites en memoria del proceso. Suficiente para un monolito de una instancia; con varias
 * instancias haría falta un almacén compartido (Redis): está en "mejoras" del README.
 * Se guarda en globalThis para que la recarga en caliente de desarrollo no lo reinicie.
 */

function createLoginLimiter(): FailureLimiter {
  const lockoutMs = env.LOGIN_LOCKOUT_MINUTES * MS_PER_MINUTE;
  return createFailureLimiter({
    maxFailures: env.LOGIN_MAX_FAILED_ATTEMPTS,
    // Spec §7: los fallos se cuentan en la misma ventana que dura el bloqueo.
    windowMs: lockoutMs,
    lockoutMs,
  });
}

/**
 * Spec §7: escrituras por usuario. Cada escritura cuenta como un "intento" en una ventana de
 * 1 minuto; al llegar al máximo, el usuario queda bloqueado hasta que termine ese minuto.
 */
function createWriteLimiter(): FailureLimiter {
  return createFailureLimiter({
    maxFailures: env.WRITE_RATE_LIMIT_PER_MINUTE,
    windowMs: MS_PER_MINUTE,
    lockoutMs: MS_PER_MINUTE,
  });
}

const globalForLimits = globalThis as typeof globalThis & {
  loginLimiter?: FailureLimiter;
  writeLimiter?: FailureLimiter;
};

/** Spec §7: intentos fallidos de login por email + IP. */
export const loginLimiter: FailureLimiter = globalForLimits.loginLimiter ?? createLoginLimiter();
const writeLimiter: FailureLimiter = globalForLimits.writeLimiter ?? createWriteLimiter();

if (env.NODE_ENV !== "production") {
  globalForLimits.loginLimiter = loginLimiter;
  globalForLimits.writeLimiter = writeLimiter;
}

export const TOO_MANY_WRITES_MESSAGE = "Demasiadas solicitudes. Espera un minuto e inténtalo de nuevo.";

/**
 * Spec §7: descuenta una escritura del usuario. Devuelve false (y no cuenta nada) si ya superó
 * el límite: la acción no debe procesarse.
 */
export function consumeWriteQuota(userId: string): boolean {
  if (writeLimiter.isBlocked(userId)) return false;
  writeLimiter.registerFailure(userId);
  return true;
}
