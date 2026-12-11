/**
 * Crea el usuario de prueba (README → "Levantar el proyecto"). Se ejecuta con `npm run db:seed`.
 *
 * Los datos salen de variables de entorno (SEED_USER_*), nunca del código (CLAUDE.md).
 * Es idempotente: si el usuario ya existe, no lo modifica.
 */
import { z } from "zod";
import { createUser } from "@/features/users/service";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { runScript, writeErr, writeOut, writeResultError } from "../scripts/lib/cli";

const seedEnvSchema = z.object({
  SEED_USER_EMAIL: z.string({ error: "Falta SEED_USER_EMAIL en .env" }),
  SEED_USER_NAME: z.string({ error: "Falta SEED_USER_NAME en .env" }),
  SEED_USER_PASSWORD: z.string({ error: "Falta SEED_USER_PASSWORD en .env" }),
});

async function main(): Promise<number> {
  if (env.NODE_ENV === "production") {
    writeErr("El seed crea un usuario de prueba: no se ejecuta con NODE_ENV=production.");
    return 1;
  }

  const parsed = seedEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    writeErr(z.prettifyError(parsed.error));
    return 1;
  }

  const result = await createUser({
    email: parsed.data.SEED_USER_EMAIL,
    name: parsed.data.SEED_USER_NAME,
    password: parsed.data.SEED_USER_PASSWORD,
  });

  if (result.ok) {
    writeOut("Usuario de prueba creado.");
    return 0;
  }
  if (result.error.code === "EMAIL_DUPLICADO") {
    writeOut("El usuario de prueba ya existe; no se modifica.");
    return 0;
  }
  writeResultError(result.error, {
    email: "SEED_USER_EMAIL",
    name: "SEED_USER_NAME",
    password: "SEED_USER_PASSWORD",
  });
  return 1;
}

void runScript(main, () => db.$disconnect());
