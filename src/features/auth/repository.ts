import "server-only";
import { db } from "@/server/db";

export type LoginCandidate = {
  readonly id: string;
  readonly passwordHash: string;
};

/** Solo lo necesario para verificar la contraseña. El correo ya llega normalizado (minúsculas). */
export async function findLoginCandidate(email: string): Promise<LoginCandidate | null> {
  return db.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true },
  });
}
