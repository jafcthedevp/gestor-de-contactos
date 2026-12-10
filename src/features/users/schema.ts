import { z } from "zod";
import { passwordSchema, userEmailSchema, userNameSchema } from "@/lib/user-fields";

/** Alta de usuario (solo por script: spec §2, sin registro público). */
export const createUserSchema = z.object({
  email: userEmailSchema,
  name: userNameSchema,
  password: passwordSchema,
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
