/** Recorta y deja un solo espacio entre palabras (R1, spec §5). */
export function collapseWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/** Quita espacios y guiones: lo que la gente escribe para separar dígitos (R5, R14, spec §5). */
export function stripDigitSeparators(value: string): string {
  return value.replace(/[\s-]/g, "");
}

/**
 * Minúsculas y sin tildes ni diéresis; la ñ queda como n (spec §5: `pena` encuentra "Peña").
 * NFD separa cada letra de su marca (á → a + ´) y luego se borran las marcas.
 */
export function foldForSearch(value: string): string {
  return collapseWhitespace(value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase());
}
