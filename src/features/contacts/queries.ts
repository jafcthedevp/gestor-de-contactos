import "server-only";
import type { Result } from "@/lib/result";
import { requireUser } from "@/server/session";
import type { ContactDetailDTO, ContactListPageDTO } from "./dto";
import { getContactDetail, getContactPhoto, listContacts } from "./service";

/**
 * Lecturas para Server Components. Cada una verifica la sesión contra la BD (`requireUser`) aunque
 * la página ya lo haga: una consulta no debe depender de quién la llame.
 */

export async function getContactsPage(params: unknown): Promise<Result<ContactListPageDTO, "VALIDACION">> {
  await requireUser();
  return listContacts(params);
}

export async function getContact(id: unknown): Promise<ContactDetailDTO | null> {
  await requireUser();
  return getContactDetail(id);
}

/** R9: bytes WebP de la foto de un contacto activo, o null. La usa `app/api/photos/[key]`. */
export async function getContactPhotoFile(photoKey: string): Promise<Buffer | null> {
  await requireUser();
  return getContactPhoto(photoKey);
}
