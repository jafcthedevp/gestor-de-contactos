import "dotenv/config";
import { z } from "zod";
import { resolveTestDatabase } from "../../scripts/lib/test-database";

/**
 * Lo que las pruebas necesitan del entorno, validado con zod (CLAUDE.md: nada entra sin esquema).
 * El usuario de prueba es el que crea `npm run db:test:reset` con SEED_USER_* (nunca datos reales).
 */
const e2eEnvSchema = z.object({
  SEED_USER_EMAIL: z.string({ error: "Falta SEED_USER_EMAIL en .env" }).trim().toLowerCase().pipe(z.email()),
  SEED_USER_PASSWORD: z.string({ error: "Falta SEED_USER_PASSWORD en .env" }).min(1),
});

const parsed = e2eEnvSchema.safeParse(process.env);
if (!parsed.success) throw new Error(z.prettifyError(parsed.error));

export const seedUser = { email: parsed.data.SEED_USER_EMAIL, password: parsed.data.SEED_USER_PASSWORD } as const;

/** La misma BD que usa la app de las pruebas (playwright.config.ts), con las mismas salvaguardas. */
export const testDatabaseUrl: string = resolveTestDatabase(process.env).url;
