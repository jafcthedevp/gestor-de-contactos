import { z } from "zod";
import { currentPasswordSchema, userEmailSchema } from "@/lib/user-fields";

/** Formulario de login. */
export const loginSchema = z.object({
  email: userEmailSchema,
  password: currentPasswordSchema,
});

export type LoginInput = z.infer<typeof loginSchema>;
