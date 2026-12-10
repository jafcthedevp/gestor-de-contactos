import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { err, ok, type Result } from "@/lib/result";
import { db } from "@/server/db";
import type { UserDTO } from "./dto";

/** Código de Prisma para violación de restricción única. */
const PRISMA_UNIQUE_VIOLATION = "P2002";

export type NewUserRow = {
  readonly email: string;
  readonly name: string;
  readonly passwordHash: string;
};

export type InsertUserError = "EMAIL_DUPLICADO";

/**
 * Inserta el usuario. El correo duplicado lo detecta el índice único de la BD (no un SELECT previo),
 * así no hay condición de carrera entre dos altas simultáneas.
 */
export async function insertUser(row: NewUserRow): Promise<Result<UserDTO, InsertUserError>> {
  try {
    const user = await db.user.create({
      data: row,
      select: { id: true, email: true, name: true },
    });
    return ok(user);
  } catch (error) {
    // users solo tiene un índice único además del id (UUID generado): email.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === PRISMA_UNIQUE_VIOLATION
    ) {
      return err("EMAIL_DUPLICADO", "Ya existe un usuario con ese correo");
    }
    throw error;
  }
}
