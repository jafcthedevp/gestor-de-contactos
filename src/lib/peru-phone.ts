import { stripDigitSeparators } from "./text";

/**
 * R5: prefijos que ofrece el desplegable del móvil. Hoy solo Perú (spec §8): agregar un país exige
 * escribir primero sus reglas de número en la spec y aquí.
 */
export const MOBILE_PREFIXES = ["+51"] as const;
export type MobilePrefix = (typeof MOBILE_PREFIXES)[number];

/** R5: texto de cada opción del desplegable (contactos y "Mi cuenta"). */
export const MOBILE_PREFIX_LABELS: Readonly<Record<MobilePrefix, string>> = { "+51": "Perú +51" };

type MobileNumberRule = { readonly pattern: RegExp; readonly message: string };

/** R5: formato del número (sin prefijo) para cada país. Perú: 9 dígitos que empiezan en 9 (MTC/OSIPTEL). */
const MOBILE_NUMBER_RULES: Readonly<Record<MobilePrefix, MobileNumberRule>> = {
  "+51": { pattern: /^9\d{8}$/, message: "El móvil tiene 9 dígitos y empieza en 9" },
};

export type PhoneParseResult =
  | { readonly ok: true; readonly e164: string }
  | { readonly ok: false; readonly message: string };

/**
 * R5: el número se escribe sin prefijo; se quitan espacios y guiones. Un `+` se rechaza en vez de
 * interpretarse: el prefijo sale solo del desplegable.
 */
export function parseMobileNumber(prefix: MobilePrefix, raw: string): PhoneParseResult {
  const digits = stripDigitSeparators(raw);
  if (digits === "") return { ok: false, message: "Escribe el número" };
  if (digits.includes("+")) return { ok: false, message: "El prefijo va en el selector; escribe solo el número" };

  const rule = MOBILE_NUMBER_RULES[prefix];
  if (!rule.pattern.test(digits)) return { ok: false, message: rule.message };
  return { ok: true, e164: prefix + digits };
}

/**
 * Inversa de `parseMobileNumber` para mostrar un móvil guardado en el formulario de edición.
 * Solo reconoce números que esta misma app guardó con un prefijo de la lista.
 */
export function splitMobileE164(e164: string): { readonly prefix: MobilePrefix; readonly number: string } | null {
  const prefix = MOBILE_PREFIXES.find((candidate) => e164.startsWith(candidate));
  return prefix === undefined ? null : { prefix, number: e164.slice(prefix.length) };
}

/** R14: el fijo es solo de Perú. */
const PERU_COUNTRY_CODE = "+51";
/** R14: prefijo nacional que se marca dentro del país; es opcional y no se guarda. */
const NATIONAL_TRUNK_PREFIX = "0";
/** R14: Lima = código 1 + 7 dígitos. */
const LIMA_LANDLINE = /^1\d{7}$/;
/** R14: provincias = código de área de 2 dígitos + 6 dígitos. */
const PROVINCE_LANDLINE = /^(\d{2})\d{6}$/;
const PROVINCE_AREA_CODE_MIN = 41;
const PROVINCE_AREA_CODE_MAX = 84;

const LANDLINE_FORMAT_MESSAGE = "Fijo inválido: Lima 01 + 7 dígitos; provincias 0 + código de área + 6 dígitos";

/** R14: `01 1234567` → `+5111234567`; `044-123456` → `+5144123456`. */
export function parseLandline(raw: string): PhoneParseResult {
  const compact = stripDigitSeparators(raw);
  if (!/^\d+$/.test(compact)) return { ok: false, message: LANDLINE_FORMAT_MESSAGE };

  const national = compact.startsWith(NATIONAL_TRUNK_PREFIX) ? compact.slice(NATIONAL_TRUNK_PREFIX.length) : compact;
  if (LIMA_LANDLINE.test(national)) return { ok: true, e164: PERU_COUNTRY_CODE + national };

  const areaCode = PROVINCE_LANDLINE.exec(national)?.[1];
  if (areaCode !== undefined) {
    const area = Number(areaCode);
    if (area >= PROVINCE_AREA_CODE_MIN && area <= PROVINCE_AREA_CODE_MAX) {
      return { ok: true, e164: PERU_COUNTRY_CODE + national };
    }
  }
  return { ok: false, message: LANDLINE_FORMAT_MESSAGE };
}

/**
 * Inversa de `parseLandline`: como se marca dentro del país, separando el código de área
 * (`+5111234567` → `01 1234567`; `+5144123456` → `044 123456`). Sirve para mostrar y para
 * precargar el formulario de edición (los espacios se aceptan al volver a guardar).
 */
export function landlineForDisplay(e164: string): string {
  if (!e164.startsWith(PERU_COUNTRY_CODE)) return e164;
  const national = e164.slice(PERU_COUNTRY_CODE.length);
  const areaLength = LIMA_LANDLINE.test(national) ? 1 : 2;
  return `${NATIONAL_TRUNK_PREFIX}${national.slice(0, areaLength)} ${national.slice(areaLength)}`;
}

/** Móvil para mostrar: `+51987654321` → `+51 987 654 321`. */
export function formatMobileForDisplay(e164: string): string {
  const split = splitMobileE164(e164);
  if (split === null) return e164;
  const groups = split.number.match(/\d{1,3}/g) ?? [split.number];
  return `${split.prefix} ${groups.join(" ")}`;
}
