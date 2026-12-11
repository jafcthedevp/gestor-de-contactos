import "server-only";
import type { Prisma, ContactType as PrismaContactType } from "@/generated/prisma/client";
import type { ContactSearchCriteria } from "@/lib/contact-search";
import { maskDni } from "@/lib/dni";
import { escapeLikePattern } from "@/lib/like-pattern";
import { err, ok, type Result } from "@/lib/result";
import { db } from "@/server/db";
import { isUniqueViolationOf } from "@/server/prisma-errors";
import { deletionDiff, diffContacts, type AuditedContact } from "./audit-diff";
import type { ContactDetailDTO, ContactListItemDTO } from "./dto";
import { contactPhotoPath } from "./paths";
import type { ContactInput, ContactType } from "./schema";

/** Si el enum de Prisma y CONTACT_TYPES (R13) se separan, esto deja de compilar. */
type SameMembers<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const contactTypesMatchPrisma: SameMembers<ContactType, PrismaContactType> = true;
void contactTypesMatchPrisma;

/** Índice único parcial de la migración inicial: DNI único entre contactos activos (R3, R11). */
const DNI_ACTIVE_INDEX = "contacts_dni_active_key";

export const DNI_DUPLICADO_MESSAGE = "Ya existe un contacto activo con este DNI";
export const NO_ENCONTRADO_MESSAGE = "El contacto no existe o fue eliminado";

/** Lo que se guarda: la entrada validada más los datos derivados que calcula el servicio. */
export type ContactWrite = ContactInput & { readonly searchName: string };

/** Foto en una edición (R10): no tocarla, o dejar esta clave (una nueva, o null para quitarla). */
export type PhotoUpdate = { readonly kind: "keep" } | { readonly kind: "set"; readonly photoKey: string | null };

type Tx = Prisma.TransactionClient;

function scalarFields(data: ContactWrite) {
  return {
    type: data.type,
    firstNames: data.firstNames,
    lastNames: data.lastNames,
    searchName: data.searchName,
    dni: data.dni,
    landlinePhone: data.landlinePhone,
  };
}

function toAudited(data: ContactWrite, photoKey: string | null): AuditedContact {
  return {
    type: data.type,
    firstNames: data.firstNames,
    lastNames: data.lastNames,
    dni: data.dni,
    phones: data.phones,
    emails: data.emails,
    landlinePhone: data.landlinePhone,
    photoKey,
  };
}

function photoUrlOf(photoKey: string | null): string | null {
  return photoKey === null ? null : contactPhotoPath(photoKey);
}

/**
 * Bloquea la fila del contacto activo hasta que termine la transacción (`FOR UPDATE`). Así una
 * edición y una eliminación simultáneas no se pisan, y el "antes" de la auditoría es el real.
 * `$queryRaw` con plantilla etiquetada: el id va como parámetro, nunca concatenado.
 */
async function lockActiveContact(tx: Tx, id: string): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "contacts" WHERE "id" = ${id}::uuid AND "deletedAt" IS NULL FOR UPDATE`;
  return rows.length === 1;
}

const orderedValues = { orderBy: { position: "asc" } } as const;

/**
 * R3, R4–R7, R10, R12–R14: crea el contacto con sus móviles, correos y foto (ya guardada en disco,
 * o null), y su registro de auditoría.
 */
export async function insertContact(
  data: ContactWrite,
  photoKey: string | null,
  userId: string,
): Promise<Result<{ readonly id: string }, "DNI_DUPLICADO">> {
  try {
    const id = await db.$transaction(async (tx) => {
      const contact = await tx.contact.create({
        data: {
          ...scalarFields(data),
          photoKey,
          createdById: userId,
          updatedById: userId,
          phones: { create: data.phones.map((number, position) => ({ number, position })) },
          emails: { create: data.emails.map((email, position) => ({ email, position })) },
        },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: { action: "CREATE", userId, contactId: contact.id, diff: diffContacts(null, toAudited(data, photoKey)) },
      });
      return contact.id;
    });
    return ok({ id });
  } catch (error) {
    if (isUniqueViolationOf(error, DNI_ACTIVE_INDEX)) {
      return err("DNI_DUPLICADO", DNI_DUPLICADO_MESSAGE, { dni: [DNI_DUPLICADO_MESSAGE] });
    }
    throw error;
  }
}

export type UpdateContactValue = {
  readonly changed: boolean;
  /** Foto que dejó de usarse (reemplazada o quitada): el servicio borra el archivo. */
  readonly unusedPhotoKey: string | null;
};

/** Edita un contacto activo. Si nada cambió no escribe ni audita. */
export async function updateContact(
  id: string,
  data: ContactWrite,
  photo: PhotoUpdate,
  userId: string,
): Promise<Result<UpdateContactValue, "DNI_DUPLICADO" | "NO_ENCONTRADO">> {
  try {
    return await db.$transaction(async (tx) => {
      if (!(await lockActiveContact(tx, id))) return err("NO_ENCONTRADO", NO_ENCONTRADO_MESSAGE);

      const current = await tx.contact.findUniqueOrThrow({
        where: { id },
        select: {
          type: true,
          firstNames: true,
          lastNames: true,
          dni: true,
          landlinePhone: true,
          photoKey: true,
          phones: { select: { number: true }, ...orderedValues },
          emails: { select: { email: true }, ...orderedValues },
        },
      });
      const photoKey = photo.kind === "keep" ? current.photoKey : photo.photoKey;
      const before: AuditedContact = {
        ...current,
        phones: current.phones.map((phone) => phone.number),
        emails: current.emails.map((email) => email.email),
      };
      const diff = diffContacts(before, toAudited(data, photoKey));
      if (Object.keys(diff).length === 0) return ok({ changed: false, unusedPhotoKey: null });

      await tx.contact.update({
        where: { id },
        data: {
          ...scalarFields(data),
          photoKey,
          updatedById: userId,
          // Reemplazo completo: el orden (position) es parte del dato y R7 se respeta en cada lista.
          phones: { deleteMany: {}, create: data.phones.map((number, position) => ({ number, position })) },
          emails: { deleteMany: {}, create: data.emails.map((email, position) => ({ email, position })) },
        },
      });
      await tx.auditLog.create({ data: { action: "UPDATE", userId, contactId: id, diff } });
      return ok({ changed: true, unusedPhotoKey: current.photoKey !== photoKey ? current.photoKey : null });
    });
  } catch (error) {
    if (isUniqueViolationOf(error, DNI_ACTIVE_INDEX)) {
      return err("DNI_DUPLICADO", DNI_DUPLICADO_MESSAGE, { dni: [DNI_DUPLICADO_MESSAGE] });
    }
    throw error;
  }
}

/** R11: eliminación lógica (libera el DNI) y R12: queda auditada. */
export async function softDeleteContact(id: string, userId: string): Promise<Result<void, "NO_ENCONTRADO">> {
  return db.$transaction(async (tx) => {
    if (!(await lockActiveContact(tx, id))) return err("NO_ENCONTRADO", NO_ENCONTRADO_MESSAGE);

    const deletedAt = new Date();
    await tx.contact.update({ where: { id }, data: { deletedAt, updatedById: userId } });
    await tx.auditLog.create({ data: { action: "DELETE", userId, contactId: id, diff: deletionDiff(deletedAt) } });
    return ok(undefined);
  });
}

/** `contains` de Prisma usa LIKE sin escapar comodines: se escapan aquí (`%` y `_` son texto). */
function containing(text: string): { contains: string } {
  return { contains: escapeLikePattern(text) };
}

/** Spec §5: un contacto aparece si coincide cualquiera de los criterios. */
function searchWhere(criteria: ContactSearchCriteria): Prisma.ContactWhereInput {
  const anyOf: Prisma.ContactWhereInput[] = [
    { AND: criteria.nameWords.map((word) => ({ searchName: containing(word) })) },
    { emails: { some: { email: containing(criteria.emailFragment) } } },
  ];
  if (criteria.dniDigits !== null) anyOf.push({ dni: containing(criteria.dniDigits) });
  if (criteria.mobileDigits !== null) anyOf.push({ phones: { some: { number: containing(criteria.mobileDigits) } } });
  if (criteria.landlineDigits !== null) anyOf.push({ landlinePhone: containing(criteria.landlineDigits) });
  return { OR: anyOf };
}

export type ContactListFilter = {
  readonly criteria: ContactSearchCriteria | null;
  readonly type: ContactType | null;
  readonly page: number;
  readonly pageSize: number;
};

/** Spec §5: solo activos (R11), filtrados y paginados en la BD. */
export async function findContactsPage(
  filter: ContactListFilter,
): Promise<{ readonly items: readonly ContactListItemDTO[]; readonly total: number }> {
  const where: Prisma.ContactWhereInput = {
    deletedAt: null,
    ...(filter.type === null ? {} : { type: filter.type }),
    ...(filter.criteria === null ? {} : searchWhere(filter.criteria)),
  };
  const firstValue = { ...orderedValues, take: 1 } as const;

  const [rows, total] = await db.$transaction([
    db.contact.findMany({
      where,
      orderBy: [{ lastNames: "asc" }, { firstNames: "asc" }, { id: "asc" }],
      skip: (filter.page - 1) * filter.pageSize,
      take: filter.pageSize,
      select: {
        id: true,
        type: true,
        firstNames: true,
        lastNames: true,
        dni: true,
        photoKey: true,
        phones: { select: { number: true }, ...firstValue },
        emails: { select: { email: true }, ...firstValue },
      },
    }),
    db.contact.count({ where }),
  ]);

  const items = rows.map(({ dni, photoKey, phones, emails, ...contact }): ContactListItemDTO => ({
    ...contact,
    maskedDni: maskDni(dni),
    photoUrl: photoUrlOf(photoKey),
    // R4/R6 garantizan al menos uno; "" solo si la BD se editara a mano saltándose la app.
    mainMobilePhone: phones[0]?.number ?? "",
    mainEmail: emails[0]?.email ?? "",
  }));
  return { items, total };
}

/** Detalle de un contacto activo, o null si no existe o fue eliminado (R11). */
export async function findContactDetail(id: string): Promise<ContactDetailDTO | null> {
  const contact = await db.contact.findFirst({
    where: { id, deletedAt: null },
    select: {
      id: true,
      type: true,
      firstNames: true,
      lastNames: true,
      dni: true,
      landlinePhone: true,
      photoKey: true,
      createdAt: true,
      updatedAt: true,
      createdBy: { select: { name: true } },
      updatedBy: { select: { name: true } },
      phones: { select: { number: true }, ...orderedValues },
      emails: { select: { email: true }, ...orderedValues },
    },
  });
  if (contact === null) return null;

  const { phones, emails, createdBy, updatedBy, photoKey, ...rest } = contact;
  return {
    ...rest,
    photoUrl: photoUrlOf(photoKey),
    mobilePhones: phones.map((phone) => phone.number),
    emails: emails.map((email) => email.email),
    createdByName: createdBy.name,
    updatedByName: updatedBy.name,
  };
}

/**
 * R9/R11: ¿la foto pertenece a un contacto activo? La ruta de fotos solo sirve esas: la de un
 * contacto eliminado o una clave que nadie usa responden igual que si no existieran.
 */
export async function isActiveContactPhoto(photoKey: string): Promise<boolean> {
  const contact = await db.contact.findFirst({ where: { photoKey, deletedAt: null }, select: { id: true } });
  return contact !== null;
}
