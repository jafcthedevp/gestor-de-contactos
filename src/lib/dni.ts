import { z } from "zod";

/** R2: el DNI peruano tiene exactamente 8 dígitos. Coincide con contacts.dni CHAR(8) y su CHECK. */
export const DNI_LENGTH = 8;
/** Spec §7: en el listado solo se ven los últimos dígitos (`****5678`). */
export const DNI_VISIBLE_DIGITS = 4;

/** En JavaScript `\d` solo acepta 0–9 ASCII (no dígitos arábigos ni de ancho completo). */
const DNI_PATTERN = new RegExp(`^\\d{${DNI_LENGTH}}$`);

export const dniSchema = z
  .string({ error: "Campo obligatorio" })
  .trim()
  .min(1, { error: "Campo obligatorio", abort: true })
  .regex(DNI_PATTERN, { error: `El DNI tiene exactamente ${DNI_LENGTH} dígitos` });

/** Spec §7: DNI enmascarado para el listado. */
export function maskDni(dni: string): string {
  const hidden = Math.max(dni.length - DNI_VISIBLE_DIGITS, 0);
  return "*".repeat(hidden) + dni.slice(hidden);
}
