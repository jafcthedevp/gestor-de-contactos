import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { uniqueWord } from "./data";
import { testDatabaseUrl } from "./env";

export type TestUser = { readonly email: string; readonly password: string; readonly name: string };

/** Solo letras, dígitos, @, punto y guion: así el comando se puede armar sin comillas. */
const SAFE_ARGUMENT = /^[A-Za-z0-9@.-]+$/;

/**
 * Crea un usuario propio para una prueba con el script real (`npm run user:create`), contra la BD
 * de pruebas. Lo usan las pruebas que cambian la cuenta (R16): si cambiaran el correo del usuario
 * de prueba, las demás no podrían iniciar sesión.
 */
export function createTestUser(): TestUser {
  const word = uniqueWord();
  const user: TestUser = {
    email: `e2e-${word.toLowerCase()}@example.com`,
    name: `Cuenta${word}`,
    password: randomBytes(18).toString("base64url"),
  };
  if (!SAFE_ARGUMENT.test(user.email) || !SAFE_ARGUMENT.test(user.name)) throw new Error("Argumento inseguro para el comando");

  // La contraseña va por la entrada estándar, nunca como argumento (igual que en el README).
  const result = spawnSync(`npm run user:create -- --email ${user.email} --name ${user.name}`, {
    shell: true,
    input: `${user.password}\n`,
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
  });
  if (result.status !== 0) {
    throw new Error(`user:create falló (código ${String(result.status)}): ${result.stderr.trim()}`);
  }
  return user;
}
