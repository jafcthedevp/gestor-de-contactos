import { z } from "zod";
import { emailSchema } from "./email";
import { collapseWhitespace } from "./text";

export { EMAIL_MAX_LENGTH } from "./email";

/** Spec §6: mínimo 10 caracteres. */
export const PASSWORD_MIN_LENGTH = 10;
/** Spec §6: tope para que nadie envíe megabytes a argon2 (abuso de CPU/memoria). */
export const PASSWORD_MAX_LENGTH = 128;
/** Coincide con users.name VARCHAR(100). */
export const USER_NAME_MIN_LENGTH = 2;
export const USER_NAME_MAX_LENGTH = 100;

/** Correo de un usuario: mismo formato que el de un contacto (minúsculas; la BD lo exige con un CHECK). */
export const userEmailSchema = emailSchema;

/** Contraseña: NO se recorta; los espacios son parte de la contraseña. */
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, { error: `Mínimo ${PASSWORD_MIN_LENGTH} caracteres` })
  .max(PASSWORD_MAX_LENGTH, { error: `Máximo ${PASSWORD_MAX_LENGTH} caracteres` });

/**
 * Contraseña que el usuario escribe para demostrar quién es (login, cambio de correo R16): solo no
 * vacía y con el tope de longitud. El mínimo de 10 es regla de creación (spec §6); repetirlo aquí
 * no agrega seguridad.
 */
export const currentPasswordSchema = z
  .string({ error: "Escribe tu contraseña" })
  .min(1, { error: "Escribe tu contraseña" })
  .max(PASSWORD_MAX_LENGTH, { error: `Máximo ${PASSWORD_MAX_LENGTH} caracteres` });

/** Nombre visible del usuario: se recortan y colapsan espacios. */
export const userNameSchema = z
  .string()
  .transform(collapseWhitespace)
  .pipe(
    z
      .string()
      .min(USER_NAME_MIN_LENGTH, { error: `Mínimo ${USER_NAME_MIN_LENGTH} caracteres` })
      .max(USER_NAME_MAX_LENGTH, { error: `Máximo ${USER_NAME_MAX_LENGTH} caracteres` }),
  );
