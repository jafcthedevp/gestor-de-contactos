import { z } from "zod";
import { collapseWhitespace } from "./text";

/** R1. El máximo coincide con contacts.firstNames / lastNames VARCHAR(80). */
export const PERSON_NAME_MIN_LENGTH = 2;
export const PERSON_NAME_MAX_LENGTH = 80;

/**
 * R1: "solo letras (incl. tildes y ñ), espacios, apóstrofo y guion".
 * "Letra" = alfabeto latino con cualquier tilde (á, ñ, ü, ç…), así entran apellidos extranjeros
 * comunes; quedan fuera dígitos, símbolos y otros alfabetos.
 */
const ALLOWED_CHARS = /^[\p{Script=Latin} '-]+$/u;
/** Empieza y termina en letra: rechaza "-", "'Ana" o "Ana -". */
const STARTS_AND_ENDS_WITH_LETTER = /^\p{Script=Latin}(?:.*\p{Script=Latin})?$/u;
/** Dos separadores juntos: "--", "''", "-'", "Ana - María". Cada guion o apóstrofo queda entre letras. */
const CONSECUTIVE_SEPARATORS = /[ '-]{2}/;

/**
 * Nombres o apellidos (R1). Se normaliza a NFC (una "á" escrita como a + ´ cuenta como una letra),
 * el apóstrofo tipográfico ’ (lo inserta el teclado del celular) pasa a ', y se colapsan espacios.
 */
export const personNameSchema = z
  .string({ error: "Campo obligatorio" })
  .transform((value) => collapseWhitespace(value.normalize("NFC").replace(/’/g, "'")))
  .pipe(
    z
      .string()
      .min(1, { error: "Campo obligatorio", abort: true })
      .min(PERSON_NAME_MIN_LENGTH, { error: `Mínimo ${PERSON_NAME_MIN_LENGTH} caracteres` })
      .max(PERSON_NAME_MAX_LENGTH, { error: `Máximo ${PERSON_NAME_MAX_LENGTH} caracteres` })
      .regex(ALLOWED_CHARS, { error: "Solo letras, espacios, apóstrofo (') y guion (-)" })
      .regex(STARTS_AND_ENDS_WITH_LETTER, { error: "Debe empezar y terminar con una letra" })
      .refine((value) => !CONSECUTIVE_SEPARATORS.test(value), {
        error: "No pongas dos separadores seguidos (espacio, apóstrofo o guion)",
      }),
  );
