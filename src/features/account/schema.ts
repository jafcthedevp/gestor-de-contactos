import { z } from "zod";
import { reportDuplicates } from "@/lib/list-duplicates";
import { mobilePhoneSchema } from "@/lib/mobile-phone-schema";
import { currentPasswordSchema, userEmailSchema } from "@/lib/user-fields";

/**
 * Reglas de la cuenta del usuario (R16). Puro: sin BD ni Next. Las reglas que dependen de lo que
 * ya está guardado (el mínimo de un móvil, la unicidad entre usuarios) las aplica el servidor.
 */

/** R16: de 0 a 2 móviles (principal + respaldo). La BD lo garantiza también (CHECK de position). */
export const USER_MAX_MOBILE_PHONES = 2;

export const PHONE_REPEATED_MESSAGE = "Este móvil ya está en la lista";
export const MOBILE_REQUIRED_MESSAGE = "Debes conservar al menos un móvil";

/** R16: cambiar el correo exige la contraseña actual. */
export const changeEmailSchema = z.object({
  email: userEmailSchema,
  currentPassword: currentPasswordSchema,
});

export type ChangeEmailInput = z.output<typeof changeEmailSchema>;

/** R16 + R5: los móviles que quedarán, en orden (el primero es el principal). Sin filas vacías. */
export const changePhonesSchema = z.object({
  phones: z
    .array(mobilePhoneSchema, { error: "Móviles inválidos" })
    .max(USER_MAX_MOBILE_PHONES, { error: `Máximo ${USER_MAX_MOBILE_PHONES} móviles` })
    .superRefine((numbers, ctx) => {
      // R16: sus dos móviles no pueden ser el mismo número.
      reportDuplicates(numbers, ctx, (index) => [index, "number"], PHONE_REPEATED_MESSAGE);
    }),
});

export type ChangePhonesInput = z.output<typeof changePhonesSchema>;

/**
 * R16: un usuario empieza sin móvil; desde que guarda el primero, siempre debe quedarle al menos
 * uno. Es decir: solo se puede terminar sin móviles si ya no tenía ninguno.
 */
export function keepsRequiredMobile(currentCount: number, nextCount: number): boolean {
  return nextCount > 0 || currentCount === 0;
}
