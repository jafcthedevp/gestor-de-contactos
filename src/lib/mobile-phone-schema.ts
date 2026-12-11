import { z } from "zod";
import { MOBILE_PREFIXES, parseMobileNumber } from "./peru-phone";

/**
 * R5: prefijo del desplegable + número → E.164. Lo usan los móviles de un contacto (R4) y los del
 * usuario (R16): mismo formato en ambos.
 */
export const mobilePhoneSchema = z
  .object({
    prefix: z.enum(MOBILE_PREFIXES, { error: "Elige un prefijo de la lista" }),
    number: z.string({ error: "Escribe el número" }),
  })
  .transform((phone, ctx) => {
    const parsed = parseMobileNumber(phone.prefix, phone.number);
    if (!parsed.ok) {
      ctx.addIssue({ code: "custom", message: parsed.message, path: ["number"] });
      return z.NEVER;
    }
    return parsed.e164;
  });
