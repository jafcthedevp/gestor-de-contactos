import { z } from "zod";
import { dniSchema } from "@/lib/dni";
import { emailSchema } from "@/lib/email";
import { personNameSchema } from "@/lib/person-name";
import { MOBILE_PREFIXES, parseLandline, parseMobileNumber } from "@/lib/peru-phone";
import { PHOTO_MAX_BYTES, PHOTO_TOO_LARGE_MESSAGE } from "@/lib/photo";

/**
 * Reglas de negocio de un contacto (spec §4). Es el ÚNICO esquema: el servidor lo usa siempre y el
 * formulario puede reutilizarlo para dar feedback rápido. Puro: sin BD ni Next.
 * La foto (R9, R10) tiene su propio esquema (`photoChangeSchema`): aquí solo lo que se ve sin abrir
 * la imagen; el contenido lo verifica el servidor (`server/photo-processing.ts`).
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

/** Valor que envía la casilla «Quitar la foto» cuando está marcada. */
export const REMOVE_PHOTO_VALUE = "true";

export const PHOTO_AND_REMOVE_MESSAGE = "Elige una foto nueva o marca «Quitar la foto», no las dos";
export const PHOTO_INVALID_MESSAGE = "Foto inválida";
export const PHOTO_EMPTY_MESSAGE = "El archivo está vacío";

/** Qué hacer con la foto al guardar (R10: subir, reemplazar o quitar; o no tocarla). */
export type PhotoChange =
  | { readonly kind: "keep" }
  | { readonly kind: "remove" }
  | { readonly kind: "upload"; readonly file: File };

/**
 * R9/R10. Campo de archivo: sin archivo elegido el navegador envía uno vacío y sin nombre
 * (`filename=""`), que significa "no subir nada". El peso se revisa aquí; el tipo real, las
 * dimensiones y la re-codificación, en el servidor. Los errores van al campo `photo`.
 */
const photoFileSchema = z
  .unknown()
  // Sin `.optional()` zod 4 exige la clave aunque el tipo sea unknown.
  .optional()
  .transform((value, ctx): File | null => {
    // Campo ausente, o vacío enviado como texto (algunos clientes, p. ej. `fetch` de Node, omiten
    // `filename=""` y el campo llega como ""). Igual que el fijo vacío (R14): no hay valor.
    if (value === undefined || value === "") return null;
    if (!(value instanceof File)) {
      ctx.addIssue({ code: "custom", message: PHOTO_INVALID_MESSAGE });
      return z.NEVER;
    }
    if (value.size === 0) {
      if (value.name === "") return null;
      ctx.addIssue({ code: "custom", message: PHOTO_EMPTY_MESSAGE });
      return z.NEVER;
    }
    if (value.size > PHOTO_MAX_BYTES) {
      ctx.addIssue({ code: "custom", message: PHOTO_TOO_LARGE_MESSAGE });
      return z.NEVER;
    }
    return value;
  });

export const photoChangeSchema = z
  .object({
    photo: photoFileSchema,
    removePhoto: z.literal(REMOVE_PHOTO_VALUE, { error: PHOTO_INVALID_MESSAGE }).optional(),
  })
  .transform(({ photo, removePhoto }, ctx): PhotoChange => {
    const remove = removePhoto !== undefined;
    if (photo !== null && remove) {
      ctx.addIssue({ code: "custom", message: PHOTO_AND_REMOVE_MESSAGE, path: ["photo"] });
      return z.NEVER;
    }
    if (photo !== null) return { kind: "upload", file: photo };
    return remove ? { kind: "remove" } : { kind: "keep" };
  });
