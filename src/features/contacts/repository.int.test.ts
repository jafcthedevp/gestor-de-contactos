import { randomInt, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildSearchName, parseContactSearch } from "@/lib/contact-search";
import { db } from "@/server/db";
import {
  findContactDetail,
  findContactsPage,
  insertContact,
  isActiveContactPhoto,
  softDeleteContact,
  updateContact,
  type ContactListFilter,
  type ContactWrite,
} from "./repository";

// Pruebas contra Postgres real (job `integration` del CI). La BD puede tener otros datos, así que
// cada ejecución usa su propio usuario, DNIs al azar y un apellido único para filtrar sus contactos.
const RUN_MARKER = Array.from({ length: 12 }, () => String.fromCharCode(97 + randomInt(26))).join("");
const RUN_LAST_NAME = `Zz${RUN_MARKER}`;

let userId: string;

beforeAll(async () => {
  const user = await db.user.create({
    data: { email: `contactos-${randomUUID()}@example.com`, name: "Prueba Contactos", passwordHash: "x" },
  });
  userId = user.id;
});

afterAll(async () => {
  // audit_logs y contacts usan onDelete: Restrict: se borran en orden (los móviles y correos caen en cascada).
  await db.auditLog.deleteMany({ where: { userId } });
  await db.contact.deleteMany({ where: { createdById: userId } });
  await db.user.delete({ where: { id: userId } });
  await db.$disconnect();
});

const KEEP_PHOTO = { kind: "keep" } as const;

/** Clave con el formato real (UUID v4 + .webp). El repositorio no toca el disco: solo la columna. */
function randomPhotoKey(): string {
  return `${randomUUID()}.webp`;
}

function randomDni(): string {
  return String(randomInt(10_000_000, 100_000_000));
}

function randomMobile(): string {
  return `+519${String(randomInt(0, 100_000_000)).padStart(8, "0")}`;
}

function contactData(overrides: Partial<ContactWrite> = {}): ContactWrite {
  const firstNames = overrides.firstNames ?? "José Ángel";
  const lastNames = overrides.lastNames ?? `Peña ${RUN_LAST_NAME}`;
  return {
    type: "CLIENTE",
    dni: randomDni(),
    phones: [randomMobile(), randomMobile()],
    emails: [`${RUN_MARKER}.${randomUUID().slice(0, 8)}@empresa.pe`],
    landlinePhone: null,
    ...overrides,
    firstNames,
    lastNames,
    searchName: buildSearchName(firstNames, lastNames),
  };
}

async function create(overrides: Partial<ContactWrite> = {}): Promise<{ id: string; data: ContactWrite }> {
  const data = contactData(overrides);
  const result = await insertContact(data, null, userId);
  if (!result.ok) throw new Error(`No se pudo crear el contacto de prueba: ${result.error.code}`);
  return { id: result.value.id, data };
}

function auditOf(contactId: string) {
  return db.auditLog.findMany({ where: { contactId }, orderBy: { at: "asc" }, select: { action: true, userId: true, diff: true } });
}

async function search(text: string, extra: Partial<ContactListFilter> = {}) {
  return findContactsPage({ criteria: parseContactSearch(text), type: null, page: 1, pageSize: 50, ...extra });
}

describe("contacts repository contra Postgres", () => {
  it("crea el contacto con móviles y correos en orden, y lo audita (R12)", async () => {
    const { id, data } = await create({ landlinePhone: "+5111234567" });

    const detail = await findContactDetail(id);
    expect(detail).toMatchObject({
      firstNames: data.firstNames,
      dni: data.dni,
      mobilePhones: data.phones,
      emails: data.emails,
      landlinePhone: "+5111234567",
      createdByName: "Prueba Contactos",
    });

    const audit = await auditOf(id);
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ action: "CREATE", userId, diff: { dni: { antes: null, despues: data.dni } } });
  });

  it("R3: rechaza un DNI de otro contacto activo con DNI_DUPLICADO", async () => {
    const { data } = await create();
    const result = await insertContact(contactData({ dni: data.dni }), null, userId);
    expect(result.ok ? null : result.error).toMatchObject({ code: "DNI_DUPLICADO", fieldErrors: { dni: expect.any(Array) } });
  });

  it("R3: con 5 altas simultáneas del mismo DNI gana exactamente una", async () => {
    const dni = randomDni();
    const results = await Promise.all(Array.from({ length: 5 }, () => insertContact(contactData({ dni }), null, userId)));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok && result.error.code === "DNI_DUPLICADO")).toHaveLength(4);
  });

  it("R11: eliminar es lógico, se audita y libera el DNI", async () => {
    const { id, data } = await create();

    expect(await softDeleteContact(id, userId)).toEqual({ ok: true, value: undefined });

    const row = await db.contact.findUnique({ where: { id }, select: { deletedAt: true } });
    expect(row?.deletedAt).toBeInstanceOf(Date);
    expect(await findContactDetail(id)).toBeNull();
    expect((await search(data.dni)).items.map((item) => item.id)).not.toContain(id);
    expect((await auditOf(id)).map((entry) => entry.action)).toEqual(["CREATE", "DELETE"]);

    const reused = await insertContact(contactData({ dni: data.dni }), null, userId);
    expect(reused.ok).toBe(true);
  });

  it("eliminar dos veces, o editar un eliminado, es NO_ENCONTRADO", async () => {
    const { id, data } = await create();
    await softDeleteContact(id, userId);

    expect((await softDeleteContact(id, userId)).ok).toBe(false);
    const updated = await updateContact(id, data, KEEP_PHOTO, userId);
    expect(updated.ok ? null : updated.error.code).toBe("NO_ENCONTRADO");
    expect((await softDeleteContact(randomUUID(), userId)).ok).toBe(false);
  });

  it("editar guarda el nuevo orden y audita solo lo que cambió", async () => {
    const { id, data } = await create();
    const [first, second] = data.phones;
    const changed = { ...data, phones: [second ?? "", first ?? ""], type: "PROVEEDOR" as const };

    expect(await updateContact(id, changed, KEEP_PHOTO, userId)).toEqual({ ok: true, value: { changed: true, unusedPhotoKey: null } });

    expect((await findContactDetail(id))?.mobilePhones).toEqual([second, first]);
    const audit = await auditOf(id);
    expect(audit.map((entry) => entry.action)).toEqual(["CREATE", "UPDATE"]);
    expect(Object.keys(audit[1]?.diff ?? {}).sort()).toEqual(["phones", "type"]);
  });

  it("editar sin cambios no escribe ni audita", async () => {
    const { id, data } = await create();
    expect(await updateContact(id, data, KEEP_PHOTO, userId)).toEqual({ ok: true, value: { changed: false, unusedPhotoKey: null } });
    expect(await auditOf(id)).toHaveLength(1);
  });

  it("R3: editar al DNI de otro contacto activo es DNI_DUPLICADO y no cambia nada", async () => {
    const other = await create();
    const { id, data } = await create();

    const result = await updateContact(id, { ...data, dni: other.data.dni, firstNames: "Otro" }, KEEP_PHOTO, userId);

    expect(result.ok ? null : result.error.code).toBe("DNI_DUPLICADO");
    expect((await findContactDetail(id))?.firstNames).toBe(data.firstNames);
    expect(await auditOf(id)).toHaveLength(1);
  });

  describe("foto (R9, R10)", () => {
    it("se crea con foto: el detalle y el listado dan su ruta autenticada, y queda auditada", async () => {
      const photoKey = randomPhotoKey();
      const data = contactData();
      const created = await insertContact(data, photoKey, userId);
      if (!created.ok) throw new Error(created.error.code);

      expect((await findContactDetail(created.value.id))?.photoUrl).toBe(`/api/photos/${photoKey}`);
      const item = (await search(data.dni)).items.find((row) => row.id === created.value.id);
      expect(item?.photoUrl).toBe(`/api/photos/${photoKey}`);
      expect((await auditOf(created.value.id))[0]?.diff).toMatchObject({ photoKey: { antes: null, despues: photoKey } });
      expect(await isActiveContactPhoto(photoKey)).toBe(true);
    });

    it("sin foto: photoUrl es null (la pantalla muestra la inicial)", async () => {
      const { id } = await create();
      expect((await findContactDetail(id))?.photoUrl).toBeNull();
    });

    it("reemplazar devuelve la clave anterior para borrar su archivo y audita el cambio", async () => {
      const oldKey = randomPhotoKey();
      const newKey = randomPhotoKey();
      const data = contactData();
      const created = await insertContact(data, oldKey, userId);
      if (!created.ok) throw new Error(created.error.code);
      const id = created.value.id;

      const result = await updateContact(id, data, { kind: "set", photoKey: newKey }, userId);
      expect(result).toEqual({ ok: true, value: { changed: true, unusedPhotoKey: oldKey } });
      expect((await auditOf(id))[1]?.diff).toEqual({ photoKey: { antes: oldKey, despues: newKey } });
      expect(await isActiveContactPhoto(oldKey)).toBe(false);
      expect(await isActiveContactPhoto(newKey)).toBe(true);
    });

    it("quitar deja la foto en null; conservarla no cambia nada", async () => {
      const photoKey = randomPhotoKey();
      const data = contactData();
      const created = await insertContact(data, photoKey, userId);
      if (!created.ok) throw new Error(created.error.code);
      const id = created.value.id;

      expect(await updateContact(id, data, KEEP_PHOTO, userId)).toEqual({
        ok: true,
        value: { changed: false, unusedPhotoKey: null },
      });
      expect(await updateContact(id, data, { kind: "set", photoKey: null }, userId)).toEqual({
        ok: true,
        value: { changed: true, unusedPhotoKey: photoKey },
      });
      expect((await findContactDetail(id))?.photoUrl).toBeNull();
    });

    it("R11: la foto de un contacto eliminado deja de servirse", async () => {
      const photoKey = randomPhotoKey();
      const created = await insertContact(contactData(), photoKey, userId);
      if (!created.ok) throw new Error(created.error.code);

      await softDeleteContact(created.value.id, userId);
      expect(await isActiveContactPhoto(photoKey)).toBe(false);
    });

    it("dos contactos no pueden compartir el mismo archivo (índice único)", async () => {
      const photoKey = randomPhotoKey();
      await insertContact(contactData(), photoKey, userId);
      await expect(insertContact(contactData(), photoKey, userId)).rejects.toThrow();
    });
  });

  describe("búsqueda (spec §5)", () => {
    it("por nombre: sin tildes, sin mayúsculas, palabras en cualquier orden, ñ como n", async () => {
      const { id } = await create({ firstNames: "Ñusta María", lastNames: `Núñez ${RUN_LAST_NAME}` });
      const ids = async (text: string) => (await search(text)).items.map((item) => item.id);

      expect(await ids(`${RUN_MARKER} nunez nusta`)).toContain(id);
      expect(await ids(`MARIA ${RUN_MARKER.toUpperCase()}`)).toContain(id);
      expect(await ids(`${RUN_MARKER} pedro`)).not.toContain(id);
    });

    it("por correo, DNI, móvil y fijo (con el 0 inicial)", async () => {
      const { id, data } = await create({ landlinePhone: "+5144123456" });
      const ids = async (text: string) => (await search(text)).items.map((item) => item.id);
      const mobile = data.phones[1] ?? "";

      expect(await ids(data.emails[0]?.toUpperCase() ?? "")).toContain(id);
      expect(await ids(data.dni)).toContain(id);
      expect(await ids(`${mobile.slice(3, 6)} ${mobile.slice(6, 9)}-${mobile.slice(9)}`)).toContain(id);
      expect(await ids("044 123456")).toContain(id);
    });

    it("% y _ se buscan como texto, no como comodines", async () => {
      const { id } = await create();
      for (const wildcard of ["%", "_"]) {
        expect((await search(wildcard)).items.map((item) => item.id)).not.toContain(id);
      }
    });

    it("filtra por tipo, pagina y ordena por apellidos", async () => {
      const lastNames = `${RUN_LAST_NAME}pag`;
      const marker = `${RUN_MARKER}pag`;
      const created = [
        await create({ firstNames: "Carla", lastNames: `Bravo ${lastNames}`, type: "PROVEEDOR" }),
        await create({ firstNames: "Ana", lastNames: `Alva ${lastNames}`, type: "PROVEEDOR" }),
        await create({ firstNames: "Beto", lastNames: `Alva ${lastNames}`, type: "PROVEEDOR" }),
        await create({ firstNames: "Dora", lastNames: `Alva ${lastNames}`, type: "CLIENTE" }),
      ];

      const page1 = await search(marker, { type: "PROVEEDOR", pageSize: 2, page: 1 });
      const page2 = await search(marker, { type: "PROVEEDOR", pageSize: 2, page: 2 });

      expect(page1.total).toBe(3);
      expect(page1.items.map((item) => item.firstNames)).toEqual(["Ana", "Beto"]);
      expect(page2.items.map((item) => item.firstNames)).toEqual(["Carla"]);
      expect(page1.items[0]).toMatchObject({
        maskedDni: `****${created[1]?.data.dni.slice(4)}`,
        mainMobilePhone: created[1]?.data.phones[0],
        mainEmail: created[1]?.data.emails[0],
      });
    });
  });
});
