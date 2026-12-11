import { createHash, randomBytes } from "node:crypto";

/** Spec §6: token aleatorio de 32 bytes (256 bits) generado con un CSPRNG. */
export const SESSION_TOKEN_BYTES = 32;

/** 32 bytes en base64url sin relleno = 43 caracteres del alfabeto base64url. */
const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Chequeo barato de forma (no de validez): descarta cookies basura sin tocar la BD. */
export function isWellFormedSessionToken(value: string): boolean {
  return SESSION_TOKEN_PATTERN.test(value);
}

/** Token que viaja en la cookie. base64url: sin `+`, `/` ni `=`, seguro en cookies. */
export function generateSessionToken(): string {
  return randomBytes(SESSION_TOKEN_BYTES).toString("base64url");
}

/**
 * Lo único que se guarda en la BD: SHA-256 del token (64 caracteres hex, coincide con
 * sessions.tokenHash CHAR(64)). Si se filtra la BD, con el hash no se puede armar una cookie válida.
 * No hace falta sal ni un hash lento: el token ya tiene 256 bits de entropía.
 */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
