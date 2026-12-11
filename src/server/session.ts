import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isWellFormedSessionToken } from "@/lib/session-token";
import {
  SESSION_COOKIE_NAME,
  activeSessionCookieOptions,
  expiredSessionCookieOptions,
  sessionPolicy,
} from "./session-config";
import {
  deleteSessionByToken,
  insertSession,
  validateSessionToken,
  type SessionUser,
} from "./session-store";

export type { SessionUser } from "./session-store";

export const LOGIN_PATH = "/login";

async function readSessionToken(): Promise<string | null> {
  const value = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  return value !== undefined && isWellFormedSessionToken(value) ? value : null;
}

/**
 * Inicia sesión: fila en la BD + cookie. Solo se puede llamar desde una Server Action o un
 * Route Handler (Next no permite escribir cookies mientras renderiza).
 */
export async function startSession(userId: string): Promise<void> {
  const { token } = await insertSession(userId, new Date(), sessionPolicy);
  (await cookies()).set(SESSION_COOKIE_NAME, token, activeSessionCookieOptions());
}

/**
 * Usuario de la sesión actual, verificado contra la BD (no solo la cookie). `cache` evita
 * repetir la consulta dentro de un mismo render; en Server Actions cada llamada consulta.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = await readSessionToken();
  if (token === null) return null;
  // Con Partial Prefetching, cookies() puede resolverse en un pre-render; `io()` hace que la
  // lectura de la hora (y la validación) ocurra siempre en la petición real, nunca en un prefetch.
  await io();
  const session = await validateSessionToken(token, new Date(), sessionPolicy);
  return session?.user ?? null;
});

/**
 * La barrera de seguridad real (no el proxy): toda página, Server Action, Route Handler y
 * consulta de datos protegida empieza con esto. Sin sesión válida → /login.
 */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (user === null) redirect(LOGIN_PATH);
  return user;
}

/** Cierra la sesión: borra la fila de la BD y la cookie. Solo en Server Action / Route Handler. */
export async function endSession(): Promise<void> {
  const token = await readSessionToken();
  if (token !== null) await deleteSessionByToken(token);
  (await cookies()).set(SESSION_COOKIE_NAME, "", expiredSessionCookieOptions());
}
