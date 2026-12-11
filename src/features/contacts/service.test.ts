import { beforeEach, describe, expect, it, vi } from "vitest";
import { err, ok } from "@/lib/result";
import {
  findContactDetail,
  findContactsPage,
  insertContact,
  softDeleteContact,
  updateContact,
} from "./repository";
import { CONTACTS_PAGE_SIZE, createContact, editContact, getContactDetail, listContacts, removeContact } from "./service";

// La BD se prueba en repository.int.test.ts; aquí solo la lógica del servicio.
vi.mock("./repository", () => ({
  NO_ENCONTRADO_MESSAGE: "El contacto no existe o fue eliminado",
  insertContact: vi.fn(),
  updateContact: vi.fn(),
  softDeleteContact: vi.fn(),
  findContactDetail: vi.fn(),
  findContactsPage: vi.fn(),
}));
const insertMock = vi.mocked(insertContact);
const updateMock = vi.mocked(updateContact);
const deleteMock = vi.mocked(softDeleteContact);
const detailMock = vi.mocked(findContactDetail);
const pageMock = vi.mocked(findContactsPage);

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

beforeEach(() => {
  vi.clearAllMocks();
});

describe("createContact", () => {
  it("guarda los datos normalizados y calcula searchName en el servidor (spec §3)", async () => {
    insertMock.mockResolvedValue(ok({ id: CONTACT_ID }));

    await expect(createContact(VALID_INPUT, USER_ID)).resolves.toEqual(ok({ id: CONTACT_ID }));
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
      USER_ID,
    );
  });

  it("ignora un searchName enviado por el cliente", async () => {
    insertMock.mockResolvedValue(ok({ id: CONTACT_ID }));
    await createContact({ ...VALID_INPUT, searchName: "trampa" }, USER_ID);
    expect(insertMock.mock.calls[0]?.[0].searchName).toBe("jose pena nunez");
  });

  it("con datos inválidos devuelve VALIDACION por campo y no toca la BD", async () => {
    const result = await createContact({ ...VALID_INPUT, dni: "123" }, USER_ID);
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
    await expect(createContact(VALID_INPUT, USER_ID)).resolves.toEqual(duplicated);
  });
});

describe("editContact / removeContact / getContactDetail", () => {
  it("un id que no es UUID es NO_ENCONTRADO y no toca la BD", async () => {
    expect((await editContact("1 OR 1=1", VALID_INPUT, USER_ID)).ok).toBe(false);
    expect((await removeContact("../etc", USER_ID)).ok).toBe(false);
    expect(await getContactDetail(42)).toBeNull();
    expect(updateMock).not.toHaveBeenCalled();
    expect(deleteMock).not.toHaveBeenCalled();
    expect(detailMock).not.toHaveBeenCalled();
  });

  it("edita con los datos normalizados", async () => {
    updateMock.mockResolvedValue(ok({ changed: true }));
    await expect(editContact(CONTACT_ID, VALID_INPUT, USER_ID)).resolves.toEqual(ok({ id: CONTACT_ID, changed: true }));
    expect(updateMock.mock.calls[0]?.[1].searchName).toBe("jose pena nunez");
  });

  it("valida antes de editar", async () => {
    const result = await editContact(CONTACT_ID, { ...VALID_INPUT, phones: [] }, USER_ID);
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

  it.each([
    [{ page: "0" }],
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
