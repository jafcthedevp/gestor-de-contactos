import { z } from "zod";
import { dniSchema } from "@/lib/dni";
import { emailSchema } from "@/lib/email";
import { personNameSchema } from "@/lib/person-name";
import { MOBILE_PREFIXES, parseLandline, parseMobileNumber } from "@/lib/peru-phone";

/**
 * Reglas de negocio de un contacto (spec §4). Es el ÚNICO esquema: el servidor lo usa siempre y el
 * formulario puede reutilizarlo para dar feedback rápido. Puro: sin BD ni Next.
 * La foto (R9, R10) llega como archivo y se valida aparte, en el servidor.
 */

/** R13. Debe coincidir con el enum ContactType de Prisma (lo comprueba repository.ts). */
export const CONTACT_TYPES = ["CLIENTE", "PROVEEDOR"] as const;
export type ContactType = (typeof CONTACT_TYPES)[number];
export const CONTACT_TYPE_LABELS: Readonly<Record<ContactType, string>> = {
  CLIENTE: "Cliente",
  PROVEEDOR: "Proveedor",
};

/** R4: al menos 1 y máximo 5 móviles. */
export const MIN_MOBILE_PHONES = 1;
export const MAX_MOBILE_PHONES = 5;
/** R6: al menos 1 y máximo 5 correos. */
export const MIN_EMAILS = 1;
export const MAX_EMAILS = 5;

/** R5: prefijo del desplegable + número → E.164. */
const mobilePhoneSchema = z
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

/**
 * R7: dentro del contacto no se repiten valores ya normalizados. El error se marca en la
 * repetición (no en la primera aparición), que es la fila que el usuario debe corregir.
 */
function reportDuplicates(
  values: readonly string[],
  ctx: z.RefinementCtx,
  pathOf: (index: number) => PropertyKey[],
  message: string,
): void {
  const seen = new Set<string>();
  values.forEach((value, index) => {
    if (seen.has(value)) ctx.addIssue({ code: "custom", message, path: pathOf(index) });
    seen.add(value);
  });
}

/** R14: opcional; vacío → sin fijo. */
const landlineSchema = z
  .string({ error: "Fijo inválido" })
  .optional()
  .transform((value, ctx) => {
    const trimmed = value?.trim() ?? "";
    if (trimmed === "") return null;
    const parsed = parseLandline(trimmed);
    if (!parsed.ok) {
      ctx.addIssue({ code: "custom", message: parsed.message });
      return z.NEVER;
    }
    return parsed.e164;
  });

export const contactSchema = z.object({
  type: z.enum(CONTACT_TYPES, { error: "Elige Cliente o Proveedor" }), // R13
  firstNames: personNameSchema, // R1
  lastNames: personNameSchema, // R1
  dni: dniSchema, // R2 (R3 lo garantiza la BD)
  phones: z
    .array(mobilePhoneSchema, { error: "Agrega al menos un móvil" })
    .min(MIN_MOBILE_PHONES, { error: "Agrega al menos un móvil" })
    .max(MAX_MOBILE_PHONES, { error: `Máximo ${MAX_MOBILE_PHONES} móviles` })
    .superRefine((numbers, ctx) => {
      reportDuplicates(numbers, ctx, (index) => [index, "number"], "Este móvil ya está en la lista");
    }), // R4, R5, R7
  emails: z
    .array(emailSchema, { error: "Agrega al menos un correo" })
    .min(MIN_EMAILS, { error: "Agrega al menos un correo" })
    .max(MAX_EMAILS, { error: `Máximo ${MAX_EMAILS} correos` })
    .superRefine((emails, ctx) => {
      reportDuplicates(emails, ctx, (index) => [index], "Este correo ya está en la lista");
    }), // R6, R7
  landlinePhone: landlineSchema, // R14
});

/** Contacto ya validado y normalizado (móviles y fijo en E.164, correos en minúsculas). */
export type ContactInput = z.output<typeof contactSchema>;
