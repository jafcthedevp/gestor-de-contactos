import { MOBILE_PREFIXES, splitMobileE164 } from "@/lib/peru-phone";
import type { FieldErrors } from "@/lib/result";
import { USER_MAX_MOBILE_PHONES } from "./schema";

/** Nombres de los campos de los formularios de "Mi cuenta". Un solo lugar para formulario y acción. */
export const ACCOUNT_FIELD = {
  email: "email",
  currentPassword: "currentPassword",
  phonePrefix: "phonePrefix",
  phoneNumber: "phoneNumber",
} as const;

function textOf(value: FormDataEntryValue | null | undefined): string {
  return typeof value === "string" ? value : "";
}

/** Entrada de `changeEmailSchema`. No valida: sigue siendo `unknown` hasta pasar por zod. */
export function emailFormDataToInput(formData: FormData): unknown {
  return {
    email: formData.get(ACCOUNT_FIELD.email) ?? undefined,
    currentPassword: formData.get(ACCOUNT_FIELD.currentPassword) ?? undefined,
  };
}

/** Lo que el formulario de correo devuelve tras un error. La contraseña nunca se devuelve. */
export function emailFormValues(formData: FormData): { readonly email: string } {
  return { email: textOf(formData.get(ACCOUNT_FIELD.email)) };
}

export type PhonesFormInput = {
  /** Entrada de `changePhonesSchema`, sin las filas vacías. */
  readonly input: unknown;
  /** Para cada móvil de `input`, la fila del formulario de la que salió (para marcar errores). */
  readonly formRows: readonly number[];
};

/**
 * Formulario de móviles (R16): filas fijas, principal y respaldo. Una fila con el número vacío
 * significa "sin móvil en esa posición" y no se envía al esquema: así, vaciar el principal deja al
 * respaldo como principal. Un valor que no es texto se pasa tal cual para que zod lo rechace.
 */
export function phonesFormDataToInput(formData: FormData): PhonesFormInput {
  const prefixes = formData.getAll(ACCOUNT_FIELD.phonePrefix);
  const numbers = formData.getAll(ACCOUNT_FIELD.phoneNumber);
  const rows = Math.max(prefixes.length, numbers.length);

  const phones: Array<{ prefix: unknown; number: unknown }> = [];
  const formRows: number[] = [];
  for (let row = 0; row < rows; row++) {
    const number = numbers[row];
    if (typeof number === "string" && number.trim() === "") continue;
    phones.push({ prefix: prefixes[row], number });
    formRows.push(row);
  }
  return { input: { phones }, formRows };
}

const PHONE_ERROR_KEY = /^phones\.(\d+)(\..*)?$/;

/**
 * Los errores del esquema y del repositorio indexan la lista ya sin filas vacías (`phones.0.number`);
 * el formulario necesita la fila en pantalla. Los errores de la lista entera (`phones`) no cambian.
 */
export function toFormRowErrors(errors: FieldErrors, formRows: readonly number[]): FieldErrors {
  const mapped: Record<string, string[]> = {};
  for (const [key, messages] of Object.entries(errors)) {
    if (messages === undefined) continue;
    const match = PHONE_ERROR_KEY.exec(key);
    const formRow = match?.[1] === undefined ? undefined : formRows[Number(match[1])];
    const target = formRow === undefined ? key : `phones.${formRow}${match?.[2] ?? ""}`;
    (mapped[target] ??= []).push(...messages);
  }
  return mapped;
}

export type PhonesFormValues = {
  /** Siempre USER_MAX_MOBILE_PHONES filas: principal y respaldo. */
  readonly phones: ReadonlyArray<{ readonly prefix: string; readonly number: string }>;
};

function padRows(rows: ReadonlyArray<{ readonly prefix: string; readonly number: string }>): PhonesFormValues {
  const padded = Array.from({ length: USER_MAX_MOBILE_PHONES }, (_, index) => rows[index] ?? { prefix: MOBILE_PREFIXES[0], number: "" });
  return { phones: padded };
}

/** Formulario precargado con los móviles guardados (E.164), completando con filas vacías. */
export function savedPhonesToFormValues(phones: readonly string[]): PhonesFormValues {
  return padRows(phones.map((e164) => splitMobileE164(e164) ?? { prefix: "", number: e164 }));
}

/** Devuelve al formulario lo que el usuario envió, fila por fila, para no reescribirlo tras un error. */
export function phonesFormValues(formData: FormData): PhonesFormValues {
  const prefixes = formData.getAll(ACCOUNT_FIELD.phonePrefix);
  const numbers = formData.getAll(ACCOUNT_FIELD.phoneNumber);
  const rows = Math.min(Math.max(prefixes.length, numbers.length), USER_MAX_MOBILE_PHONES);
  return padRows(
    Array.from({ length: rows }, (_, index) => ({ prefix: textOf(prefixes[index]), number: textOf(numbers[index]) })),
  );
}
