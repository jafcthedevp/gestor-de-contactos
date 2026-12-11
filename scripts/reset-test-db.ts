/**
 * Recrea la BD de pruebas desde cero: la borra, la crea, aplica las migraciones y carga el usuario
 * de prueba (SEED_USER_*). Se ejecuta con `npm run db:test:reset`.
 *
 * Solo toca TEST_DATABASE_URL; las salvaguardas están en `resolveTestDatabase`.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Client } from "pg";
import { runScript, writeOut } from "./lib/cli";
import { resolveTestDatabase, type TestDatabase } from "./lib/test-database";

const PRISMA_CLI = fileURLToPath(new URL("../node_modules/prisma/build/index.js", import.meta.url));

async function recreateDatabase(db: TestDatabase): Promise<void> {
  const client = new Client({ connectionString: db.maintenanceUrl });
  await client.connect();
  try {
    // Un nombre de BD no puede ir como parámetro ($1): se escapa con pg y, además, ya pasó la
    // validación de resolveTestDatabase (solo [a-z0-9_]).
    const name = client.escapeIdentifier(db.name);
    // FORCE cierra las conexiones abiertas (p. ej. un `next start` de una prueba anterior).
    await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await client.query(`CREATE DATABASE ${name}`);
  } finally {
    await client.end();
  }
}

/** Ejecuta la CLI de Prisma contra la BD de pruebas (la variable del entorno gana sobre .env). */
function runPrisma(args: readonly string[], db: TestDatabase): number {
  const result = spawnSync(process.execPath, [PRISMA_CLI, ...args], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: db.url },
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

async function main(): Promise<number> {
  const db = resolveTestDatabase(process.env);

  writeOut(`Recreando la BD de pruebas "${db.name}"…`);
  await recreateDatabase(db);

  const migrated = runPrisma(["migrate", "deploy"], db);
  if (migrated !== 0) return migrated;

  const seeded = runPrisma(["db", "seed"], db);
  if (seeded !== 0) return seeded;

  writeOut(`BD de pruebas "${db.name}" lista.`);
  return 0;
}

void runScript(main, async () => {});
