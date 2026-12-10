import "server-only";
import { argon2id, hash, verify } from "argon2";

/**
 * Spec §6: contraseñas con argon2id.
 * Parámetros por encima del mínimo de OWASP (19 MiB, t=2, p=1). El hash resultante guarda
 * algoritmo, parámetros y sal, así que se pueden subir en el futuro sin invalidar hashes viejos.
 */
const ARGON2_OPTIONS = {
  type: argon2id,
  memoryCost: 64 * 1024, // KiB → 64 MiB
  timeCost: 3,
  parallelism: 1,
} as const;

export async function hashPassword(plain: string): Promise<string> {
  return hash(plain, ARGON2_OPTIONS);
}

/** Compara en tiempo constante. Un hash con formato inválido es un bug, no un login fallido: lanza. */
export async function verifyPassword(passwordHash: string, plain: string): Promise<boolean> {
  return verify(passwordHash, plain);
}
