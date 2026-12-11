import { z } from "zod";

/**
 * BD de pruebas (README → "Pruebas"). Las pruebas de integración y `npm run db:test:reset` usan
 * TEST_DATABASE_URL, nunca DATABASE_URL: así no dejan datos en la BD de desarrollo.
 *
 * El reset BORRA la BD entera, por eso el nombre debe terminar en este sufijo y no puede ser la
 * misma BD que DATABASE_URL. Si alguien copia mal la URL, el script se niega en vez de borrarla.
 */
export const TEST_DATABASE_SUFFIX = "_test";
/** Solo minúsculas, dígitos y _: el nombre va como identificador en DROP/CREATE DATABASE. */
const DATABASE_NAME = /^[a-z][a-z0-9_]*$/;
/** BD que Postgres crea siempre; desde ella se borra y se crea la de pruebas. */
const MAINTENANCE_DATABASE = "postgres";

const postgresUrl = (variable: string) =>
  z
    .string({ error: `Falta ${variable} en .env (ver .env.example)` })
    .pipe(z.url({ protocol: /^postgres(ql)?$/, error: `${variable} debe ser una URL postgresql://` }))
    .transform((value) => new URL(value));

const envSchema = z.object({
  DATABASE_URL: postgresUrl("DATABASE_URL"),
  TEST_DATABASE_URL: postgresUrl("TEST_DATABASE_URL"),
});

export interface TestDatabase {
  readonly url: string;
  readonly name: string;
  /** Misma conexión, pero a la BD `postgres` (no se puede borrar la BD a la que uno está conectado). */
  readonly maintenanceUrl: string;
}

function databaseName(url: URL): string {
  return decodeURIComponent(url.pathname.replace(/^\//, ""));
}

function sameServer(a: URL, b: URL): boolean {
  return a.hostname === b.hostname && a.port === b.port;
}

export function resolveTestDatabase(env: Readonly<Record<string, string | undefined>>): TestDatabase {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
  const { DATABASE_URL: dev, TEST_DATABASE_URL: test } = parsed.data;

  const name = databaseName(test);
  if (!DATABASE_NAME.test(name) || !name.endsWith(TEST_DATABASE_SUFFIX)) {
    throw new Error(
      `TEST_DATABASE_URL debe apuntar a una BD cuyo nombre termine en "${TEST_DATABASE_SUFFIX}" ` +
        "(solo minúsculas, dígitos y _). Esa BD se borra entera en cada reset.",
    );
  }
  if (sameServer(dev, test) && databaseName(dev) === name) {
    throw new Error("TEST_DATABASE_URL apunta a la misma BD que DATABASE_URL: usa otra (p. ej. <nombre>_test).");
  }

  const maintenance = new URL(test);
  maintenance.pathname = `/${MAINTENANCE_DATABASE}`;
  maintenance.search = "";
  return { url: test.toString(), name, maintenanceUrl: maintenance.toString() };
}
