import { MOBILE_PREFIXES, landlineForDisplay, splitMobileE164 } from "@/lib/peru-phone";
import type { ContactDetailDTO } from "./dto";
import { REMOVE_PHOTO_VALUE } from "./schema";

/**
 * Nombres de los campos del formulario de contacto. Los móviles y correos se repiten (una fila por
 * valor); el servidor los junta por posición. Un solo lugar para el formulario y la acción.
 */
export const CONTACT_FIELD = {
  type: "type",
  firstNames: "firstNames",
  lastNames: "lastNames",
  dni: "dni",
  phonePrefix: "phonePrefix",
  phoneNumber: "phoneNumber",
  email: "email",
  landlinePhone: "landlinePhone",
  photo: "photo",
  removePhoto: "removePhoto",
} as const;

/**
 * Convierte el FormData en la forma que espera `contactSchema`. No valida nada: el resultado sigue
 * siendo `unknown` hasta pasar por zod. Un valor que no es texto (p. ej. un archivo donde se
 * esperaba texto) se pasa tal cual para que zod lo rechace.
 */
export function contactFormDataToInput(formData: FormData): unknown {
  const field = (name: string): FormDataEntryValue | undefined => formData.get(name) ?? undefined;
  const prefixes = formData.getAll(CONTACT_FIELD.phonePrefix);
  const numbers = formData.getAll(CONTACT_FIELD.phoneNumber);
  const rows = Math.max(prefixes.length, numbers.length);

  return {
    type: field(CONTACT_FIELD.type),
    firstNames: field(CONTACT_FIELD.firstNames),
    lastNames: field(CONTACT_FIELD.lastNames),
    dni: field(CONTACT_FIELD.dni),
    phones: Array.from({ length: rows }, (_, index) => ({ prefix: prefixes[index], number: numbers[index] })),
    emails: formData.getAll(CONTACT_FIELD.email),
    landlinePhone: field(CONTACT_FIELD.landlinePhone),
  };
}

/**
 * Campos de la foto (R9, R10) en la forma que espera `photoChangeSchema`. El archivo se pasa tal
 * cual (File); el esquema y el servidor deciden si sirve.
 */
export function photoFormDataToInput(formData: FormData): unknown {
  return {
    photo: formData.get(CONTACT_FIELD.photo) ?? undefined,
    removePhoto: formData.get(CONTACT_FIELD.removePhoto) ?? undefined,
  };
}

/** Lo que muestra el formulario: siempre texto, tal como se escribió (o se cargó para editar). */
export type ContactFormValues = {
  readonly type: string;
  readonly firstNames: string;
  readonly lastNames: string;
  readonly dni: string;
  readonly phones: ReadonlyArray<{ readonly prefix: string; readonly number: string }>;
  readonly emails: readonly string[];
  readonly landlinePhone: string;
  /** Casilla «Quitar la foto» (R10). El archivo no se puede devolver: el navegador no lo permite. */
  readonly removePhoto: boolean;
};

/** Formulario vacío: una fila de móvil (con el primer prefijo del desplegable, R5) y una de correo. */
export const EMPTY_CONTACT_FORM: ContactFormValues = {
  type: "",
  firstNames: "",
  lastNames: "",
  dni: "",
  phones: [{ prefix: MOBILE_PREFIXES[0], number: "" }],
  emails: [""],
  landlinePhone: "",
  removePhoto: false,
};

function textOf(value: FormDataEntryValue | null | undefined): string {
  return typeof value === "string" ? value : "";
}

/**
 * Devuelve al formulario lo que el usuario envió, para que un error no le obligue a reescribir
 * todo. Solo texto: un archivo u otro valor raro se devuelve vacío.
 */
export function contactFormValues(formData: FormData): ContactFormValues {
  const prefixes = formData.getAll(CONTACT_FIELD.phonePrefix);
  const numbers = formData.getAll(CONTACT_FIELD.phoneNumber);
  const rows = Math.max(prefixes.length, numbers.length);
  return {
    type: textOf(formData.get(CONTACT_FIELD.type)),
    firstNames: textOf(formData.get(CONTACT_FIELD.firstNames)),
    lastNames: textOf(formData.get(CONTACT_FIELD.lastNames)),
    dni: textOf(formData.get(CONTACT_FIELD.dni)),
    phones: Array.from({ length: rows }, (_, index) => ({
      prefix: textOf(prefixes[index]),
      number: textOf(numbers[index]),
    })),
    emails: formData.getAll(CONTACT_FIELD.email).map(textOf),
    landlinePhone: textOf(formData.get(CONTACT_FIELD.landlinePhone)),
    removePhoto: formData.get(CONTACT_FIELD.removePhoto) === REMOVE_PHOTO_VALUE,
  };
}

/** ¿Se envió un archivo de foto? (tras un error hay que pedir que lo vuelva a elegir). */
export function hasPhotoFile(formData: FormData): boolean {
  const photo = formData.get(CONTACT_FIELD.photo);
  return photo instanceof File && photo.size > 0;
}

/** Formulario de edición precargado con el contacto guardado. */
export function contactDetailToFormValues(detail: ContactDetailDTO): ContactFormValues {
  return {
    type: detail.type,
    firstNames: detail.firstNames,
    lastNames: detail.lastNames,
    dni: detail.dni,
    phones: detail.mobilePhones.map((e164) => splitMobileE164(e164) ?? { prefix: "", number: e164 }),
    emails: detail.emails,
    landlinePhone: detail.landlinePhone === null ? "" : landlineForDisplay(detail.landlinePhone),
    removePhoto: false,
  };
}
