import "server-only";
import { z } from "zod";
import { err, type Result } from "@/lib/result";
import { hashPassword } from "@/server/password";
import type { UserDTO } from "./dto";
import { insertUser, type InsertUserError } from "./repository";
import { createUserSchema } from "./schema";

export type CreateUserError = "VALIDACION" | InsertUserError;

/** Valida con zod (la entrada llega como `unknown`), hashea con argon2id y guarda. */
export async function createUser(input: unknown): Promise<Result<UserDTO, CreateUserError>> {
  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) {
    return err("VALIDACION", "Datos de usuario inválidos", z.flattenError(parsed.error).fieldErrors);
  }

  const { email, name, password } = parsed.data;
  const passwordHash = await hashPassword(password);
  return insertUser({ email, name, passwordHash });
}
