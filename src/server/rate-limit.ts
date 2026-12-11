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

const globalForLimits = globalThis as typeof globalThis & { loginLimiter?: FailureLimiter };

/** Spec §7: intentos fallidos de login por email + IP. */
export const loginLimiter: FailureLimiter = globalForLimits.loginLimiter ?? createLoginLimiter();

if (env.NODE_ENV !== "production") {
  globalForLimits.loginLimiter = loginLimiter;
}
