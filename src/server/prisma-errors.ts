import "server-only";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";

/** Código de Prisma para violación de restricción única. */
const PRISMA_UNIQUE_VIOLATION = "P2002";

/**
 * Forma de `error.meta` con el adaptador de Postgres (verificada contra Prisma 7 + adapter-pg).
 * `meta` llega como `unknown` para TypeScript, así que se lee con zod y no con casts.
 */
const uniqueViolationMetaSchema = z.object({
  driverAdapterError: z.object({
    cause: z.object({ constraint: z.object({ index: z.string() }) }),
  }),
});

/**
 * ¿El error es la violación de ESTE índice único? Se compara por nombre para no confundir, p. ej.,
 * un DNI duplicado (R3) con un móvil repetido (R7) en la misma operación.
 */
export function isUniqueViolationOf(error: unknown, indexName: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== PRISMA_UNIQUE_VIOLATION) {
    return false;
  }
  const meta = uniqueViolationMetaSchema.safeParse(error.meta);
  return meta.success && meta.data.driverAdapterError.cause.constraint.index === indexName;
}
