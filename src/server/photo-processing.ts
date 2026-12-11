import "server-only";
import sharp, { type Metadata } from "sharp";
import { detectImageFormat } from "@/lib/image-signature";
import { PHOTO_MAX_BYTES, PHOTO_MAX_DIMENSION, PHOTO_OUTPUT_SIZE, PHOTO_TOO_LARGE_MESSAGE } from "@/lib/photo";
import { err, ok, type Result } from "@/lib/result";

/** Calidad WebP de la foto guardada: a 160 px no se distingue del original y pesa ~5–10 KB. */
const OUTPUT_WEBP_QUALITY = 80;

export const PHOTO_FORMAT_MESSAGE = "La foto debe ser JPEG, PNG o WebP";
export const PHOTO_DIMENSIONS_MESSAGE = `La foto supera ${PHOTO_MAX_DIMENSION}×${PHOTO_MAX_DIMENSION} px`;
export const PHOTO_UNREADABLE_MESSAGE = "No se pudo leer la imagen: puede estar dañada";

export type PhotoError = "FOTO_INVALIDA";

const invalid = (message: string) => err("FOTO_INVALIDA" as const, message, { photo: [message] });

/**
 * R9: valida la foto subida y la convierte en un WebP cuadrado de 160 px sin metadatos.
 *
 * 1. Peso (la acción ya lo limita, pero esta función no confía en quien la llama).
 * 2. Magic bytes: JPEG, PNG o WebP. Un .jpg que en realidad es texto, SVG o PDF no pasa.
 * 3. Dimensiones leídas de la cabecera ANTES de decodificar, y `limitInputPixels` como segundo
 *    candado: una "bomba de descompresión" (archivo chico, imagen gigante) no llega a expandirse.
 * 4. Re-codificación: se gira según EXIF y se descartan todos los metadatos (EXIF/GPS, perfiles);
 *    lo que se guarda son píxeles nuevos, no el archivo del usuario.
 */
export async function processPhoto(input: Uint8Array): Promise<Result<Buffer, PhotoError>> {
  if (input.byteLength > PHOTO_MAX_BYTES) return invalid(PHOTO_TOO_LARGE_MESSAGE);

  const format = detectImageFormat(input);
  if (format === null) return invalid(PHOTO_FORMAT_MESSAGE);

  let metadata: Metadata;
  try {
    // Solo lee la cabecera (no decodifica píxeles), así que aquí no hace falta el límite: sin él,
    // una imagen enorme da el mensaje de dimensiones en vez de "no se pudo leer".
    metadata = await sharp(input, { limitInputPixels: false }).metadata();
  } catch {
    // La cabecera no se pudo leer: error esperado del archivo subido, no del servidor.
    return invalid(PHOTO_UNREADABLE_MESSAGE);
  }
  // libvips confirma el formato que dicen los magic bytes (una cabecera falsa no basta).
  if (metadata.format !== format) return invalid(PHOTO_FORMAT_MESSAGE);
  if (metadata.width > PHOTO_MAX_DIMENSION || metadata.height > PHOTO_MAX_DIMENSION) {
    return invalid(PHOTO_DIMENSIONS_MESSAGE);
  }

  const image = sharp(input, {
    // Segundo candado: aunque la cabecera mintiera, libvips no decodifica más de esto.
    limitInputPixels: PHOTO_MAX_DIMENSION * PHOTO_MAX_DIMENSION,
    // Animaciones (APNG, WebP animado): solo el primer cuadro.
    pages: 1,
    failOn: "error",
  });
  try {
    const output = await image
      .autoOrient()
      // Recorta al centro para llenar el cuadrado (el avatar es redondo).
      .resize(PHOTO_OUTPUT_SIZE, PHOTO_OUTPUT_SIZE, { fit: "cover" })
      .webp({ quality: OUTPUT_WEBP_QUALITY })
      .toBuffer();
    return ok(output);
  } catch {
    // Datos dañados después de una cabecera válida (p. ej. un JPEG truncado).
    return invalid(PHOTO_UNREADABLE_MESSAGE);
  }
}
