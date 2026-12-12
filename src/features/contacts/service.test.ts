import { beforeEach, describe, expect, it, vi } from "vitest";
import { err, ok } from "@/lib/result";
import { logError } from "@/server/log";
import type * as LogModule from "@/server/log";
import { processPhoto } from "@/server/photo-processing";
import { photoStorage } from "@/server/storage";
import {
  findContactDetail,
  findContactsPage,
  insertContact,
  isActiveContactPhoto,
  softDeleteContact,
  updateContact,
} from "./repository";
import {
  CONTACTS_PAGE_SIZE,
  createContact,
  editContact,
  getContactDetail,
  getContactPhoto,
  listContacts,
  removeContact,
} from "./service";

// La BD se prueba en repository.int.test.ts; aquí solo la lógica del servicio.
vi.mock("./repository", () => ({
  NO_ENCONTRADO_MESSAGE: "El contacto no existe o fue eliminado",
  insertContact: vi.fn(),
  updateContact: vi.fn(),
  softDeleteContact: vi.fn(),
  findContactDetail: vi.fn(),
  findContactsPage: vi.fn(),
  isActiveContactPhoto: vi.fn(),
}));
// La imagen se prueba en photo-processing.test.ts y el disco en file-storage.test.ts.
vi.mock("@/server/photo-processing", () => ({ processPhoto: vi.fn() }));
vi.mock("@/server/log", async (importOriginal) => ({
  ...(await importOriginal<typeof LogModule>()),
  logError: vi.fn(),
}));
vi.mock("@/server/storage", () => ({ photoStorage: { save: vi.fn(), read: vi.fn(), remove: vi.fn() } }));
const insertMock = vi.mocked(insertContact);
const updateMock = vi.mocked(updateContact);
const deleteMock = vi.mocked(softDeleteContact);
const detailMock = vi.mocked(findContactDetail);
const pageMock = vi.mocked(findContactsPage);
const activePhotoMock = vi.mocked(isActiveContactPhoto);
const processMock = vi.mocked(processPhoto);
const saveMock = vi.mocked(photoStorage.save);
const readMock = vi.mocked(photoStorage.read);
const removeFileMock = vi.mocked(photoStorage.remove);

const USER_ID = "0190c9a0-0000-7000-8000-000000000001";
const CONTACT_ID = "0190c9a0-0000-7000-8000-000000000002";
const VALID_INPUT = {
  type: "PROVEEDOR",
  firstNames: "José",
  lastNames: "Peña  Núñez",
  dni: "12345678",
  phones: [{ prefix: "+51", number: "987 654 321" }],
  emails: ["Jose@Empresa.pe"],
  landlinePhone: "01 1234567",
};

/** Formulario sin archivo elegido y sin «Quitar la foto». */
const NO_PHOTO = { photo: new File([], "") };
const OLD_KEY = "0190c9a0-0000-4000-8000-0000000000a1.webp";
const NEW_KEY = "0190c9a0-0000-4000-8000-0000000000b2.webp";
const WEBP = Buffer.from("webp-procesado");
const uploading = () => ({ photo: new File([Uint8Array.from([0xff, 0xd8, 0xff])], "foto.jpg") });

beforeEach(() => {
  vi.clearAllMocks();
  processMock.mockResolvedValue(ok(WEBP));
  saveMock.mockResolvedValue(NEW_KEY);
  removeFileMock.mockResolvedValue(undefined);
});

describe("createContact", () => {
  it("guarda los datos normalizados y calcula searchName en el servidor (spec §3)", async () => {
    insertMock.mockResolvedValue(ok({ id: CONTACT_ID }));

    await expect(createContact(VALID_INPUT, NO_PHOTO, USER_ID)).resolves.toEqual(ok({ id: CONTACT_ID }));
    expect(insertMock).toHaveBeenCalledWith(
      {
        type: "PROVEEDOR",
        firstNames: "José",
        lastNames: "Peña Núñez",
        searchName: "jose pena nunez",
        dni: "12345678",
        phones: ["+51987654321"],
        emails: ["jose@empresa.pe"],
        landlinePhone: "+5111234567",
      },
      null,
      USER_ID,
    );
  });

  it("ignora un searchName enviado por el cliente", async () => {
    insertMock.mockResolvedValue(ok({ id: CONTACT_ID }));
    await createContact({ ...VALID_INPUT, searchName: "trampa" }, NO_PHOTO, USER_ID);
    expect(insertMock.mock.calls[0]?.[0].searchName).toBe("jose pena nunez");
  });

  it("con datos inválidos devuelve VALIDACION por campo y no toca la BD", async () => {
    const result = await createContact({ ...VALID_INPUT, dni: "123" }, NO_PHOTO, USER_ID);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("VALIDACION");
      expect(result.error.fieldErrors?.dni).toBeDefined();
    }
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("propaga DNI_DUPLICADO del repositorio (R3)", async () => {
    const duplicated = err("DNI_DUPLICADO", "Ya existe un contacto activo con este DNI");
    insertMock.mockResolvedValue(duplicated);
    await expect(createContact(VALID_INPUT, NO_PHOTO, USER_ID)).resolves.toEqual(duplicated);
  });
});

describe("editContact / removeContact / getContactDetail", () => {
  it("un id que no es UUID es NO_ENCONTRADO y no toca la BD", async () => {
    expect((await editContact("1 OR 1=1", VALID_INPUT, NO_PHOTO, USER_ID)).ok).toBe(false);
    expect((await removeContact("../etc", USER_ID)).ok).toBe(false);
    expect(await getContactDetail(42)).toBeNull();
    expect(updateMock).not.toHaveBeenCalled();
    expect(deleteMock).not.toHaveBeenCalled();
    expect(detailMock).not.toHaveBeenCalled();
  });

  it("edita con los datos normalizados", async () => {
    updateMock.mockResolvedValue(ok({ changed: true, unusedPhotoKey: null }));
    await expect(editContact(CONTACT_ID, VALID_INPUT, NO_PHOTO, USER_ID)).resolves.toEqual(ok({ id: CONTACT_ID, changed: true }));
    expect(updateMock.mock.calls[0]?.[1].searchName).toBe("jose pena nunez");
  });

  it("valida antes de editar", async () => {
    const result = await editContact(CONTACT_ID, { ...VALID_INPUT, phones: [] }, NO_PHOTO, USER_ID);
    expect(result.ok ? null : result.error.code).toBe("VALIDACION");
    expect(updateMock).not.toHaveBeenCalled();
  });
});

describe("listContacts (spec §5)", () => {
  it("sin parámetros pide la página 1 de 20, sin filtros", async () => {
    pageMock.mockResolvedValue({ items: [], total: 0 });
    const result = await listContacts({});
    expect(result).toEqual(ok({ items: [], total: 0, page: 1, pageCount: 1 }));
    expect(pageMock).toHaveBeenCalledWith({ criteria: null, type: null, page: 1, pageSize: 20 });
    expect(CONTACTS_PAGE_SIZE).toBe(20);
  });

  it("calcula el número de páginas", async () => {
    pageMock.mockResolvedValue({ items: [], total: 41 });
    const result = await listContacts({ page: "3", type: "CLIENTE", q: " Peña " });
    expect(result.ok ? result.value.pageCount : null).toBe(3);
    expect(pageMock).toHaveBeenCalledWith(
      expect.objectContaining({ page: 3, type: "CLIENTE", criteria: expect.objectContaining({ nameWords: ["pena"] }) }),
    );
  });

  it("«Todos» en el buscador envía type vacío: es lo mismo que no filtrar", async () => {
    pageMock.mockResolvedValue({ items: [], total: 0 });
    const result = await listContacts({ q: "pena", type: "" });
    expect(result.ok).toBe(true);
    expect(pageMock).toHaveBeenCalledWith(expect.objectContaining({ type: null }));
  });

  it.each([
    [{ page: "0" }],
    [{ type: ["CLIENTE", "PROVEEDOR"] }],
    [{ page: "abc" }],
    [{ page: "1.5" }],
    [{ type: "OTRO" }],
    [{ q: ["a", "b"] }],
    [{ q: "x".repeat(101) }],
  ])("rechaza parámetros inválidos %j sin consultar la BD", async (params) => {
    const result = await listContacts(params);
    expect(result.ok ? null : result.error.code).toBe("VALIDACION");
    expect(pageMock).not.toHaveBeenCalled();
  });
});

describe("foto (R9, R10)", () => {
  it("al crear: procesa, guarda el WebP y pasa su clave al repositorio", async () => {
    insertMock.mockResolvedValue(ok({ id: CONTACT_ID }));
    await expect(createContact(VALID_INPUT, uploading(), USER_ID)).resolves.toEqual(ok({ id: CONTACT_ID }));
    expect(saveMock).toHaveBeenCalledWith(WEBP);
    expect(insertMock.mock.calls[0]?.[1]).toBe(NEW_KEY);
    expect(removeFileMock).not.toHaveBeenCalled();
  });

  it("si la BD rechaza el alta (DNI duplicado), borra el archivo recién guardado", async () => {
    insertMock.mockResolvedValue(err("DNI_DUPLICADO", "Ya existe un contacto activo con este DNI"));
    const result = await createContact(VALID_INPUT, uploading(), USER_ID);
    expect(result.ok ? null : result.error.code).toBe("DNI_DUPLICADO");
    expect(removeFileMock).toHaveBeenCalledWith(NEW_KEY);
  });

  it("si la BD falla de forma inesperada, borra el archivo y relanza el error", async () => {
    insertMock.mockRejectedValue(new Error("BD caída"));
    await expect(createContact(VALID_INPUT, uploading(), USER_ID)).rejects.toThrow("BD caída");
    expect(removeFileMock).toHaveBeenCalledWith(NEW_KEY);
  });

  it("muestra a la vez los errores del contacto y de la foto, sin guardar nada", async () => {
    processMock.mockResolvedValue(
      err("FOTO_INVALIDA", "La foto debe ser JPEG, PNG o WebP", { photo: ["La foto debe ser JPEG, PNG o WebP"] }),
    );
    const result = await createContact({ ...VALID_INPUT, dni: "123" }, uploading(), USER_ID);
    expect(result.ok ? null : result.error.fieldErrors).toEqual({
      dni: expect.any(Array),
      photo: ["La foto debe ser JPEG, PNG o WebP"],
    });
    expect(saveMock).not.toHaveBeenCalled();
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("al editar sin tocar la foto, no guarda archivos y pide conservarla", async () => {
    updateMock.mockResolvedValue(ok({ changed: true, unusedPhotoKey: null }));
    await editContact(CONTACT_ID, VALID_INPUT, NO_PHOTO, USER_ID);
    expect(updateMock.mock.calls[0]?.[2]).toEqual({ kind: "keep" });
    expect(processMock).not.toHaveBeenCalled();
    expect(saveMock).not.toHaveBeenCalled();
    expect(removeFileMock).not.toHaveBeenCalled();
  });

  it("al reemplazar: guarda la nueva y, después de la BD, borra la anterior", async () => {
    updateMock.mockResolvedValue(ok({ changed: true, unusedPhotoKey: OLD_KEY }));
    await expect(editContact(CONTACT_ID, VALID_INPUT, uploading(), USER_ID)).resolves.toEqual(
      ok({ id: CONTACT_ID, changed: true }),
    );
    expect(updateMock.mock.calls[0]?.[2]).toEqual({ kind: "set", photoKey: NEW_KEY });
    expect(removeFileMock).toHaveBeenCalledWith(OLD_KEY);
    expect(removeFileMock).not.toHaveBeenCalledWith(NEW_KEY);
  });

  it("al quitar: deja null y borra el archivo anterior", async () => {
    updateMock.mockResolvedValue(ok({ changed: true, unusedPhotoKey: OLD_KEY }));
    await editContact(CONTACT_ID, VALID_INPUT, { ...NO_PHOTO, removePhoto: "true" }, USER_ID);
    expect(updateMock.mock.calls[0]?.[2]).toEqual({ kind: "set", photoKey: null });
    expect(saveMock).not.toHaveBeenCalled();
    expect(removeFileMock).toHaveBeenCalledWith(OLD_KEY);
  });

  it("si el contacto ya no existe, borra la foto nueva y no toca la anterior", async () => {
    updateMock.mockResolvedValue(err("NO_ENCONTRADO", "El contacto no existe o fue eliminado"));
    await editContact(CONTACT_ID, VALID_INPUT, uploading(), USER_ID);
    expect(removeFileMock).toHaveBeenCalledTimes(1);
    expect(removeFileMock).toHaveBeenCalledWith(NEW_KEY);
  });

  it("si no se puede borrar la foto anterior, el cambio igual se confirma y se registra sin datos personales", async () => {
    updateMock.mockResolvedValue(ok({ changed: true, unusedPhotoKey: OLD_KEY }));
    removeFileMock.mockRejectedValue(Object.assign(new Error("EACCES"), { code: "EACCES" }));

    await expect(editContact(CONTACT_ID, VALID_INPUT, uploading(), USER_ID)).resolves.toEqual(
      ok({ id: CONTACT_ID, changed: true }),
    );
    expect(vi.mocked(logError)).toHaveBeenCalledWith("photo_file_remove_failed", { photoKey: OLD_KEY, error: "EACCES" });
  });

  describe("getContactPhoto", () => {
    it("una clave mal formada no consulta la BD ni el disco", async () => {
      expect(await getContactPhoto("../../.env")).toBeNull();
      expect(activePhotoMock).not.toHaveBeenCalled();
      expect(readMock).not.toHaveBeenCalled();
    });

    it("la foto de un contacto eliminado (o que nadie usa) no se lee del disco", async () => {
      activePhotoMock.mockResolvedValue(false);
      expect(await getContactPhoto(OLD_KEY)).toBeNull();
      expect(readMock).not.toHaveBeenCalled();
    });

    it("la de un contacto activo se lee", async () => {
      activePhotoMock.mockResolvedValue(true);
      readMock.mockResolvedValue(WEBP);
      expect(await getContactPhoto(OLD_KEY)).toBe(WEBP);
    });
  });
});
