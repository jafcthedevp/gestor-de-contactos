import { z } from "zod";
import { PASSWORD_MAX_LENGTH, userEmailSchema } from "@/lib/user-fields";

/**
 * Formulario de login. La contraseña solo se exige no vacía y con el tope de longitud: el mínimo
 * de 10 caracteres es regla de creación (spec §6), y repetirla aquí no agrega seguridad.
 */
export const loginSchema = z.object({
  email: userEmailSchema,
  password: z
    .string({ error: "Escribe tu contraseña" })
    .min(1, { error: "Escribe tu contraseña" })
    .max(PASSWORD_MAX_LENGTH, { error: `Máximo ${PASSWORD_MAX_LENGTH} caracteres` }),
});

export type LoginInput = z.infer<typeof loginSchema>;
