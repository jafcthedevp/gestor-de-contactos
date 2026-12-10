import "server-only";
import { z } from "zod";

/**
 * Variables de entorno del servidor, validadas una sola vez al arrancar.
 * Si falta alguna o es inválida, la app NO arranca (falla rápido y con mensaje claro)
 * en lugar de fallar más tarde con un `undefined` difícil de rastrear.
 *
 * Toda variable nueva se agrega aquí y en `.env.example`.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: "Debe ser una URL postgresql://" }),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    // prettifyError muestra qué variable falla y por qué, sin imprimir su valor (podría ser secreto).
    throw new Error(`Variables de entorno inválidas:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

export const env: Env = loadEnv();
