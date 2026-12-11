/**
 * R9 y R10: reglas de la foto del contacto. Puro (sin Node ni Next): lo usan el formulario, el
 * esquema, el procesamiento con sharp y `next.config.ts` (límite del cuerpo de la Server Action).
 */

const MEGABYTE = 1024 * 1024;

/** R9: peso máximo del archivo que sube el usuario. */
export const PHOTO_MAX_BYTES = 2 * MEGABYTE;
/** R9: ancho y alto máximos de la imagen original. */
export const PHOTO_MAX_DIMENSION = 4000;
/**
 * R9: la foto guardada es un cuadrado WebP de este lado: el doble del avatar más grande (80 px en
 * el detalle), para que se vea nítida en pantallas de alta densidad sin descargar píxeles de más.
 */
export const PHOTO_OUTPUT_SIZE = 160;

/** R9: formatos aceptados, verificados por magic bytes (`image-signature.ts`). */
export const PHOTO_FORMATS = ["jpeg", "png", "webp"] as const;
export type PhotoFormat = (typeof PHOTO_FORMATS)[number];

/** Solo ayuda al selector de archivos del navegador; el servidor no confía en el tipo declarado. */
export const PHOTO_ACCEPT_ATTRIBUTE = "image/jpeg,image/png,image/webp";

export const PHOTO_TOO_LARGE_MESSAGE = `La foto pesa más de ${PHOTO_MAX_BYTES / MEGABYTE} MB`;
export const PHOTO_HELP_TEXT = `JPEG, PNG o WebP, hasta ${PHOTO_MAX_BYTES / MEGABYTE} MB y ${PHOTO_MAX_DIMENSION}×${PHOTO_MAX_DIMENSION} px.`;

/**
 * Margen para el resto del formulario de contacto (textos, campos internos de Next y separadores
 * multipart). Los textos con sus máximos (R1–R7, R14) no llegan a 5 KB; el margen sobra.
 */
const CONTACT_FORM_TEXT_MARGIN_BYTES = 256 * 1024;

/**
 * Límite del cuerpo de las Server Actions (`next.config.ts`). Por encima, Next rechaza la petición
 * antes de leerla; por debajo, el servidor valida el peso exacto de la foto (PHOTO_MAX_BYTES).
 */
export const SERVER_ACTION_BODY_LIMIT_BYTES = PHOTO_MAX_BYTES + CONTACT_FORM_TEXT_MARGIN_BYTES;

/**
 * Nombre del archivo guardado (`contacts.photoKey`): UUID v4 aleatorio + ".webp". Lo genera el
 * servidor; nunca sale de lo que escribe el usuario, así que no puede ser una ruta (`../`).
 */
const PHOTO_KEY_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$/;
export const PHOTO_KEY_EXTENSION = ".webp";

export function isPhotoKey(value: string): boolean {
  return PHOTO_KEY_PATTERN.test(value);
}
