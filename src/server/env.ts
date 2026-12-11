import "server-only";
import path from "node:path";
import { z } from "zod";
import { isInsideDirectory } from "@/lib/path-inside";

/**
 * Variables de entorno del servidor, validadas una sola vez al arrancar.
 * Si falta alguna o es inválida, la app NO arranca (falla rápido y con mensaje claro)
 * en lugar de fallar más tarde con un `undefined` difícil de rastrear.
 *
 * Toda variable nueva se agrega aquí y en `.env.example`.
 */
/** Entero positivo leído de una variable de entorno (que siempre llega como texto). */
const positiveInt = z.coerce.number().int().positive();

/** Carpeta pública de Next: lo que esté aquí se sirve a cualquiera, sin sesión. */
const PUBLIC_DIR = path.resolve("public");

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: "Debe ser una URL postgresql://" }),

    // Spec §6: sesión persistente con expiración deslizante.
    SESSION_TTL_DAYS: positiveInt,
    SESSION_RENEW_THRESHOLD_DAYS: positiveInt,

    // Spec §7: fuerza bruta en el login (por email + IP).
    LOGIN_MAX_FAILED_ATTEMPTS: positiveInt,
    LOGIN_LOCKOUT_MINUTES: positiveInt,

    // Spec §7: escrituras (crear/editar/eliminar/subir foto) por minuto y por usuario.
    WRITE_RATE_LIMIT_PER_MINUTE: positiveInt,

    // R9: fotos de contactos. Relativa a la carpeta del proyecto o absoluta.
    STORAGE_DIR: z
      .string()
      .min(1)
      .transform((directory) => path.resolve(directory))
      .refine((directory) => !isInsideDirectory(PUBLIC_DIR, directory), {
        error: "STORAGE_DIR no puede estar dentro de public/: las fotos quedarían públicas sin sesión",
      }),
  })
  .refine((env) => env.SESSION_RENEW_THRESHOLD_DAYS < env.SESSION_TTL_DAYS, {
    error: "SESSION_RENEW_THRESHOLD_DAYS debe ser menor que SESSION_TTL_DAYS",
    path: ["SESSION_RENEW_THRESHOLD_DAYS"],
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
