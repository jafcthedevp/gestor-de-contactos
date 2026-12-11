/** Reglas de vigencia de la sesión (spec §6). Puro: el "ahora" se recibe, no se lee del reloj. */

export const MS_PER_MINUTE = 60 * 1000;
export const MS_PER_DAY = 24 * 60 * MS_PER_MINUTE;

export type SessionPolicy = {
  /** Duración de la sesión desde que se crea o se renueva. */
  readonly ttlMs: number;
  /** Si a la sesión le queda menos que esto, se renueva por otro `ttlMs`. */
  readonly renewThresholdMs: number;
};

export type SessionStatus = "expired" | "renew" | "valid";

export function sessionExpiry(now: Date, policy: SessionPolicy): Date {
  return new Date(now.getTime() + policy.ttlMs);
}

export function evaluateSession(expiresAt: Date, now: Date, policy: SessionPolicy): SessionStatus {
  const remainingMs = expiresAt.getTime() - now.getTime();
  if (remainingMs <= 0) return "expired";
  if (remainingMs < policy.renewThresholdMs) return "renew";
  return "valid";
}
