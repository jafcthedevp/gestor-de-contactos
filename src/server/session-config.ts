import "server-only";
import { sessionCookieName, sessionCookieOptions, type SessionCookieOptions } from "@/lib/session-cookie";
import { MS_PER_DAY, type SessionPolicy } from "@/lib/session-policy";
import { env } from "./env";

/** Configuración de la sesión derivada de las variables de entorno (spec §6). */

const isProduction = env.NODE_ENV === "production";

export const sessionPolicy: SessionPolicy = {
  ttlMs: env.SESSION_TTL_DAYS * MS_PER_DAY,
  renewThresholdMs: env.SESSION_RENEW_THRESHOLD_DAYS * MS_PER_DAY,
};

export const SESSION_COOKIE_NAME: string = sessionCookieName(isProduction);

const MS_PER_SECOND = 1000;

/** Opciones de la cookie con la duración completa de la sesión. */
export function activeSessionCookieOptions(): SessionCookieOptions {
  return sessionCookieOptions(isProduction, sessionPolicy.ttlMs / MS_PER_SECOND);
}

/** Mismas opciones con `Max-Age=0`: el navegador la borra (y respeta el prefijo `__Host-`). */
export function expiredSessionCookieOptions(): SessionCookieOptions {
  return sessionCookieOptions(isProduction, 0);
}
