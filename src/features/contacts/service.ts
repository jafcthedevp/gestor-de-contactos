import "server-only";
import { z } from "zod";
import { SEARCH_QUERY_MAX_LENGTH, buildSearchName, parseContactSearch } from "@/lib/contact-search";
import { fieldErrorsFromZod } from "@/lib/field-errors";
import { err, ok, type Result } from "@/lib/result";
import type { ContactDetailDTO, ContactListPageDTO } from "./dto";
import {
  NO_ENCONTRADO_MESSAGE,
  findContactDetail,
  findContactsPage,
  insertContact,
  softDeleteContact,
  updateContact,
  type ContactWrite,
} from "./repository";
import { CONTACT_TYPES, contactSchema, type ContactInput } from "./schema";

/** Spec §5: paginado de 20 en 20. */
export const CONTACTS_PAGE_SIZE = 20;

const VALIDATION_MESSAGE = "Revisa los campos marcados";

/** Los ids son UUID; uno mal formado se trata como "no existe" (no se distingue hacia afuera). */
const contactIdSchema = z.uuid();

function toWrite(input: ContactInput): ContactWrite {
  return { ...input, searchName: buildSearchName(input.firstNames, input.lastNames) };
}

export type CreateContactError = "VALIDACION" | "DNI_DUPLICADO";

export async function createContact(
  input: unknown,
  userId: string,
): Promise<Result<{ readonly id: string }, CreateContactError>> {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return err("VALIDACION", VALIDATION_MESSAGE, fieldErrorsFromZod(parsed.error));
  return insertContact(toWrite(parsed.data), userId);
}

export type EditContactError = "VALIDACION" | "DNI_DUPLICADO" | "NO_ENCONTRADO";

export async function editContact(
  id: unknown,
  input: unknown,
  userId: string,
): Promise<Result<{ readonly id: string; readonly changed: boolean }, EditContactError>> {
  const parsedId = contactIdSchema.safeParse(id);
  if (!parsedId.success) return err("NO_ENCONTRADO", NO_ENCONTRADO_MESSAGE);

  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return err("VALIDACION", VALIDATION_MESSAGE, fieldErrorsFromZod(parsed.error));

  const result = await updateContact(parsedId.data, toWrite(parsed.data), userId);
  return result.ok ? ok({ id: parsedId.data, changed: result.value.changed }) : result;
}

export async function removeContact(id: unknown, userId: string): Promise<Result<void, "NO_ENCONTRADO">> {
  const parsedId = contactIdSchema.safeParse(id);
  if (!parsedId.success) return err("NO_ENCONTRADO", NO_ENCONTRADO_MESSAGE);
  return softDeleteContact(parsedId.data, userId);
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
  type: z.enum(CONTACT_TYPES, { error: "Tipo inválido" }).optional(),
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
