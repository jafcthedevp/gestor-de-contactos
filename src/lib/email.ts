import { z } from "zod";

/** RFC 5321: longitud máxima de una dirección. Coincide con users.email y contact_emails.email VARCHAR(254). */
export const EMAIL_MAX_LENGTH = 254;

/**
 * Correo (spec §6 para usuarios, R6 para contactos): se recorta y se guarda en minúsculas
 * (la BD lo exige con un CHECK), así `Ana@x.pe` y `ana@x.pe` son el mismo correo.
 */
export const emailSchema = z
  .string({ error: "Campo obligatorio" })
  .trim()
  .toLowerCase()
  .pipe(
    z
      .string()
      .min(1, { error: "Escribe el correo" })
      .pipe(
        z
          .email({ error: "Correo inválido" })
          .max(EMAIL_MAX_LENGTH, { error: `Máximo ${EMAIL_MAX_LENGTH} caracteres` }),
      ),
  );
