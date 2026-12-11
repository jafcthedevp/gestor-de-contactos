import { collapseWhitespace, foldForSearch, stripDigitSeparators } from "./text";

/** Spec §5: tope de lo que se acepta en el buscador (evita consultas enormes). */
export const SEARCH_QUERY_MAX_LENGTH = 100;

/**
 * Spec §3/§5: `searchName` = nombres + apellidos en minúsculas y sin tildes. Lo calcula el servidor
 * en cada alta y edición, solo aquí.
 */
export function buildSearchName(firstNames: string, lastNames: string): string {
  return foldForSearch(`${firstNames} ${lastNames}`);
}

/** Qué comparar en cada columna (spec §5). Un contacto aparece si coincide cualquiera. */
export type ContactSearchCriteria = {
  /** Cada palabra debe estar contenida en `searchName`, en cualquier orden. */
  readonly nameWords: readonly string[];
  /** Contenido en algún correo. */
  readonly emailFragment: string;
  /** Solo si el texto son dígitos (sin espacios ni guiones): contenido en el DNI. */
  readonly dniDigits: string | null;
  /** Solo si el texto son dígitos (sin espacios, guiones ni `+`): contenido en algún móvil. */
  readonly mobileDigits: string | null;
  /** Como `mobileDigits` pero sin un `0` inicial, porque R14 guarda el fijo sin él. */
  readonly landlineDigits: string | null;
};

const ONLY_DIGITS = /^\d+$/;

/** Devuelve `null` si no hay nada que buscar (texto vacío o solo espacios). */
export function parseContactSearch(raw: string): ContactSearchCriteria | null {
  const text = collapseWhitespace(raw);
  if (text === "") return null;

  const withoutSeparators = stripDigitSeparators(text);
  const dniDigits = ONLY_DIGITS.test(withoutSeparators) ? withoutSeparators : null;
  const phoneCandidate = withoutSeparators.replace(/\+/g, "");
  const mobileDigits = ONLY_DIGITS.test(phoneCandidate) ? phoneCandidate : null;
  const landlineCandidate = mobileDigits?.replace(/^0/, "") ?? "";

  return {
    nameWords: foldForSearch(text).split(" "),
    emailFragment: text.toLowerCase(),
    dniDigits,
    mobileDigits,
    landlineDigits: landlineCandidate === "" ? null : landlineCandidate,
  };
}
