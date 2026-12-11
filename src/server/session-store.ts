import "server-only";
import { evaluateSession, sessionExpiry, type SessionPolicy } from "@/lib/session-policy";
import { generateSessionToken, hashSessionToken } from "@/lib/session-token";
import { db } from "./db";

/**
 * Sesiones en la BD (spec §6). Sin cookies ni Next: solo datos, para poder probarlo contra
 * Postgres. En la BD se guarda únicamente el hash del token.
 */

export type SessionUser = {
  readonly id: string;
  readonly email: string;
  readonly name: string;
};

export type ValidatedSession = {
  /** Id de la fila (no el token): permite cerrar las DEMÁS sesiones del usuario (R16). */
  readonly sessionId: string;
  readonly user: SessionUser;
  readonly expiresAt: Date;
};

export type CreatedSession = {
  /** Token en claro: va a la cookie y no se vuelve a ver. */
  readonly token: string;
  readonly expiresAt: Date;
};

/** Crea la sesión y, de paso, borra las sesiones vencidas de ese usuario. */
export async function insertSession(
  userId: string,
  now: Date,
  policy: SessionPolicy,
): Promise<CreatedSession> {
  const token = generateSessionToken();
  const expiresAt = sessionExpiry(now, policy);
  await db.$transaction([
    db.session.deleteMany({ where: { userId, expiresAt: { lte: now } } }),
    db.session.create({ data: { tokenHash: hashSessionToken(token), userId, expiresAt } }),
  ]);
  return { token, expiresAt };
}

/**
 * Valida un token. Vencida → se borra y devuelve null. Con menos del umbral restante → se
 * renueva (expiración deslizante). `updateMany`/`deleteMany` no fallan si otra petición
 * (p. ej. un logout simultáneo) ya la borró.
 */
export async function validateSessionToken(
  token: string,
  now: Date,
  policy: SessionPolicy,
): Promise<ValidatedSession | null> {
  const session = await db.session.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    select: { id: true, expiresAt: true, user: { select: { id: true, email: true, name: true } } },
  });
  if (session === null) return null;

  switch (evaluateSession(session.expiresAt, now, policy)) {
    case "expired":
      await db.session.deleteMany({ where: { id: session.id } });
      return null;
    case "renew": {
      const expiresAt = sessionExpiry(now, policy);
      const { count } = await db.session.updateMany({
        where: { id: session.id },
        data: { expiresAt },
      });
      return count === 1 ? { sessionId: session.id, user: session.user, expiresAt } : null;
    }
    case "valid":
      return { sessionId: session.id, user: session.user, expiresAt: session.expiresAt };
  }
}

export async function deleteSessionByToken(token: string): Promise<void> {
  await db.session.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
}
