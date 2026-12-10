import { z } from "zod";

/** Spec §6: mínimo 10 caracteres. */
export const PASSWORD_MIN_LENGTH = 10;
/** Spec §6: tope para que nadie envíe megabytes a argon2 (abuso de CPU/memoria). */
export const PASSWORD_MAX_LENGTH = 128;
/** RFC 5321: longitud máxima de una dirección de correo. Coincide con users.email VARCHAR(254). */
export const EMAIL_MAX_LENGTH = 254;
/** Coincide con users.name VARCHAR(100). */
export const USER_NAME_MIN_LENGTH = 2;
export const USER_NAME_MAX_LENGTH = 100;

/** Correo de un usuario: se recorta y se guarda en minúsculas (la BD lo exige con un CHECK). */
export const userEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(
    z
      .email({ error: "Correo inválido" })
      .max(EMAIL_MAX_LENGTH, { error: `Máximo ${EMAIL_MAX_LENGTH} caracteres` }),
  );

/** Contraseña: NO se recorta; los espacios son parte de la contraseña. */
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, { error: `Mínimo ${PASSWORD_MIN_LENGTH} caracteres` })
  .max(PASSWORD_MAX_LENGTH, { error: `Máximo ${PASSWORD_MAX_LENGTH} caracteres` });

/** Nombre visible del usuario: se recortan y colapsan espacios. */
export const userNameSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/\s+/g, " "))
  .pipe(
    z
      .string()
      .min(USER_NAME_MIN_LENGTH, { error: `Mínimo ${USER_NAME_MIN_LENGTH} caracteres` })
      .max(USER_NAME_MAX_LENGTH, { error: `Máximo ${USER_NAME_MAX_LENGTH} caracteres` }),
  );
