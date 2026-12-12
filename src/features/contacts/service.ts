import "server-only";
import { z } from "zod";
import { SEARCH_QUERY_MAX_LENGTH, buildSearchName, parseContactSearch } from "@/lib/contact-search";
import { fieldErrorsFromZod } from "@/lib/field-errors";
import { isPhotoKey } from "@/lib/photo";
import { err, ok, type FieldErrors, type Result } from "@/lib/result";
import { errorCodeOf, logError } from "@/server/log";
import { processPhoto } from "@/server/photo-processing";
import { photoStorage } from "@/server/storage";
import type { ContactDetailDTO, ContactListPageDTO } from "./dto";
import {
  NO_ENCONTRADO_MESSAGE,
  findContactDetail,
  findContactsPage,
  insertContact,
  isActiveContactPhoto,
  softDeleteContact,
  updateContact,
  type ContactWrite,
  type PhotoUpdate,
} from "./repository";
import { CONTACT_TYPES, contactSchema, photoChangeSchema, type ContactInput } from "./schema";

/** Spec §5: paginado de 20 en 20. */
export const CONTACTS_PAGE_SIZE = 20;

const VALIDATION_MESSAGE = "Revisa los campos marcados";

/** Los ids son UUID; uno mal formado se trata como "no existe" (no se distingue hacia afuera). */
const contactIdSchema = z.uuid();

function toWrite(input: ContactInput): ContactWrite {
  return { ...input, searchName: buildSearchName(input.firstNames, input.lastNames) };
}

/** Foto ya revisada (R9): no tocarla, quitarla, o los bytes WebP listos para guardar. */
type CheckedPhoto = { readonly kind: "keep" } | { readonly kind: "remove" } | { readonly kind: "upload"; readonly webp: Buffer };

/**
 * R9/R10: esquema (peso, archivo vs. quitar) y luego el contenido (magic bytes, dimensiones,
 * re-codificación). Se revisa aunque el resto del formulario tenga errores, para mostrarlos todos
 * de una vez.
 */
async function checkPhoto(photoInput: unknown): Promise<Result<CheckedPhoto, "VALIDACION">> {
  const parsed = photoChangeSchema.safeParse(photoInput);
  if (!parsed.success) return err("VALIDACION", VALIDATION_MESSAGE, fieldErrorsFromZod(parsed.error));
  if (parsed.data.kind !== "upload") return ok(parsed.data);

  const processed = await processPhoto(new Uint8Array(await parsed.data.file.arrayBuffer()));
  if (!processed.ok) return err("VALIDACION", VALIDATION_MESSAGE, processed.error.fieldErrors);
  return ok({ kind: "upload", webp: processed.value });
}

/** Valida contacto y foto juntos; si algo falla, devuelve los errores de ambos. */
async function validateSubmission(
  input: unknown,
  photoInput: unknown,
): Promise<Result<{ readonly contact: ContactInput; readonly photo: CheckedPhoto }, "VALIDACION">> {
  const contact = contactSchema.safeParse(input);
  const photo = await checkPhoto(photoInput);
  if (contact.success && photo.ok) return ok({ contact: contact.data, photo: photo.value });

  const fieldErrors: FieldErrors = {
    ...(contact.success ? {} : fieldErrorsFromZod(contact.error)),
    ...(photo.ok ? {} : photo.error.fieldErrors),
  };
  return err("VALIDACION", VALIDATION_MESSAGE, fieldErrors);
}

/**
 * Borra un archivo de foto que ya no se usa. Si falla, la operación del usuario ya terminó bien
 * (o ya falló por otra razón): se registra (la clave es un UUID, no un dato personal) y queda un
 * archivo huérfano, en vez de mostrar un error por algo que no hizo el usuario.
 */
async function discardPhotoFile(photoKey: string | null): Promise<void> {
  if (photoKey === null) return;
  try {
    await photoStorage.remove(photoKey);
  } catch (error) {
    logError("photo_file_remove_failed", { photoKey, error: errorCodeOf(error) });
  }
}

/**
 * Guarda la foto nueva (si hay) y ejecuta la escritura en la BD. Si la BD rechaza el cambio
 * (`Result` de error) o falla, el archivo recién guardado se borra: no quedan fotos sin contacto.
 */
async function withNewPhotoFile<T, E extends string>(
  photo: CheckedPhoto,
  write: (newPhotoKey: string | null) => Promise<Result<T, E>>,
): Promise<Result<T, E>> {
  const newPhotoKey = photo.kind === "upload" ? await photoStorage.save(photo.webp) : null;
  try {
    const result = await write(newPhotoKey);
    if (!result.ok) await discardPhotoFile(newPhotoKey);
    return result;
  } catch (error) {
    await discardPhotoFile(newPhotoKey);
    throw error;
  }
}

export type CreateContactError = "VALIDACION" | "DNI_DUPLICADO";

export async function createContact(
  input: unknown,
  photoInput: unknown,
  userId: string,
): Promise<Result<{ readonly id: string }, CreateContactError>> {
  const valid = await validateSubmission(input, photoInput);
  if (!valid.ok) return valid;
  const { contact, photo } = valid.value;
  return withNewPhotoFile(photo, (photoKey) => insertContact(toWrite(contact), photoKey, userId));
}

export type EditContactError = "VALIDACION" | "DNI_DUPLICADO" | "NO_ENCONTRADO";

export async function editContact(
  id: unknown,
  input: unknown,
  photoInput: unknown,
  userId: string,
): Promise<Result<{ readonly id: string; readonly changed: boolean }, EditContactError>> {
  const parsedId = contactIdSchema.safeParse(id);
  if (!parsedId.success) return err("NO_ENCONTRADO", NO_ENCONTRADO_MESSAGE);

  const valid = await validateSubmission(input, photoInput);
  if (!valid.ok) return valid;
  const { contact, photo } = valid.value;

  const result = await withNewPhotoFile(photo, (newPhotoKey) => {
    const photoUpdate: PhotoUpdate =
      photo.kind === "keep" ? { kind: "keep" } : { kind: "set", photoKey: newPhotoKey };
    return updateContact(parsedId.data, toWrite(contact), photoUpdate, userId);
  });
  if (!result.ok) return result;
  // R10: la foto reemplazada o quitada se borra del disco (la auditoría conserva su nombre).
  await discardPhotoFile(result.value.unusedPhotoKey);
  return ok({ id: parsedId.data, changed: result.value.changed });
}

export async function removeContact(id: unknown, userId: string): Promise<Result<void, "NO_ENCONTRADO">> {
  const parsedId = contactIdSchema.safeParse(id);
  if (!parsedId.success) return err("NO_ENCONTRADO", NO_ENCONTRADO_MESSAGE);
  return softDeleteContact(parsedId.data, userId);
}

/**
 * R9: bytes de una foto, solo si pertenece a un contacto activo. Una clave mal formada, de un
 * contacto eliminado o sin archivo dan null (la ruta responde 404 en todos los casos).
 */
export async function getContactPhoto(photoKey: string): Promise<Buffer | null> {
  if (!isPhotoKey(photoKey)) return null;
  if (!(await isActiveContactPhoto(photoKey))) return null;
  return photoStorage.read(photoKey);
}

export async function getContactDetail(id: unknown): Promise<ContactDetailDTO | null> {
  const parsedId = contactIdSchema.safeParse(id);
  return parsedId.success ? findContactDetail(parsedId.data) : null;
}

/** Parámetros del listado tal como llegan en la URL (`?q=…&type=…&page=…`). */
const listParamsSchema = z.object({
  q: z
    .string({ error: "Búsqueda inválida" })
    .max(SEARCH_QUERY_MAX_LENGTH, { error: `La búsqueda admite hasta ${SEARCH_QUERY_MAX_LENGTH} caracteres` })
    .optional(),
  // Spec §5: filtro opcional. El buscador es un `<form method="get">` y la opción «Todos» envía
  // `type=` (vacío): es lo mismo que no filtrar.
  type: z
    .string({ error: "Tipo inválido" })
    .optional()
    .transform((value) => (value === "" ? undefined : value))
    .pipe(z.enum(CONTACT_TYPES, { error: "Tipo inválido" }).optional()),
  page: z.coerce.number({ error: "Página inválida" }).int({ error: "Página inválida" }).min(1, { error: "Página inválida" }).optional(),
});

export async function listContacts(params: unknown): Promise<Result<ContactListPageDTO, "VALIDACION">> {
  const parsed = listParamsSchema.safeParse(params);
  if (!parsed.success) {
    return err("VALIDACION", parsed.error.issues[0]?.message ?? VALIDATION_MESSAGE, fieldErrorsFromZod(parsed.error));
  }

  const page = parsed.data.page ?? 1;
  const { items, total } = await findContactsPage({
    criteria: parseContactSearch(parsed.data.q ?? ""),
    type: parsed.data.type ?? null,
    page,
    pageSize: CONTACTS_PAGE_SIZE,
  });
  return ok({ items, total, page, pageCount: Math.max(1, Math.ceil(total / CONTACTS_PAGE_SIZE)) });
}
