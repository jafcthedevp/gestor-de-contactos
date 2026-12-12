import { describe, expect, it } from "vitest";
import { fieldErrorsFromZod } from "@/lib/field-errors";
import { contactSchema, photoChangeSchema } from "./schema";

// Los topes se escriben como literales (los de la spec), no con las constantes del código:
// si alguien cambia la constante, la prueba debe fallar.
const SPEC_MAX_MOBILE_PHONES = 5; // R4
const SPEC_MAX_EMAILS = 5; // R6
const SPEC_PHOTO_MAX_BYTES = 2 * 1024 * 1024; // R9

const VALID = {
  type: "CLIENTE",
  firstNames: " José  María ",
  lastNames: "Peña",
  dni: "12345678",
  phones: [{ prefix: "+51", number: "987 654 321" }],
  emails: [" Ana@Empresa.PE "],
  landlinePhone: "",
} as const;

/** Errores por campo de una entrada inválida (falla la prueba si resultara válida). */
function errorsOf(input: unknown): Record<string, readonly string[] | undefined> {
  const result = contactSchema.safeParse(input);
  expect(result.success).toBe(false);
  return result.success ? {} : fieldErrorsFromZod(result.error);
}

describe("contactSchema", () => {
  it("normaliza un contacto válido", () => {
    expect(contactSchema.parse(VALID)).toEqual({
      type: "CLIENTE",
      firstNames: "José María",
      lastNames: "Peña",
      dni: "12345678",
      phones: ["+51987654321"],
      emails: ["ana@empresa.pe"],
      landlinePhone: null,
    });
  });

  it("R13: el tipo es obligatorio y solo Cliente o Proveedor", () => {
    expect(errorsOf({ ...VALID, type: undefined }).type).toBeDefined();
    expect(errorsOf({ ...VALID, type: "OTRO" }).type).toBeDefined();
  });

  it("R1/R2: marca nombres, apellidos y DNI inválidos en su campo", () => {
    const errors = errorsOf({ ...VALID, firstNames: "", lastNames: "P3ña", dni: "1234" });
    expect(Object.keys(errors).sort()).toEqual(["dni", "firstNames", "lastNames"]);
  });

  describe("R4/R5: móviles", () => {
    it("exige al menos uno", () => {
      expect(errorsOf({ ...VALID, phones: [] }).phones).toEqual(["Agrega al menos un móvil"]);
      expect(errorsOf({ ...VALID, phones: undefined }).phones).toBeDefined();
    });

    it(`acepta ${SPEC_MAX_MOBILE_PHONES} y rechaza ${SPEC_MAX_MOBILE_PHONES + 1}`, () => {
      const phones = (count: number) =>
        Array.from({ length: count }, (_, index) => ({ prefix: "+51", number: `98765432${index}` }));
      expect(contactSchema.safeParse({ ...VALID, phones: phones(SPEC_MAX_MOBILE_PHONES) }).success).toBe(true);
      expect(errorsOf({ ...VALID, phones: phones(SPEC_MAX_MOBILE_PHONES + 1) }).phones).toBeDefined();
    });

    it("marca la fila exacta del número inválido", () => {
      const errors = errorsOf({
        ...VALID,
        phones: [{ prefix: "+51", number: "987654321" }, { prefix: "+51", number: "+51987654322" }],
      });
      expect(errors["phones.1.number"]).toEqual([expect.stringContaining("selector")]);
    });

    it("rechaza un prefijo que no está en el desplegable", () => {
      const errors = errorsOf({ ...VALID, phones: [{ prefix: "+34", number: "987654321" }] });
      expect(errors["phones.0.prefix"]).toBeDefined();
    });

    it("el fijo no cuenta como móvil (R4)", () => {
      expect(errorsOf({ ...VALID, phones: [], landlinePhone: "01 1234567" }).phones).toBeDefined();
    });
  });

  describe("R6: correos", () => {
    it("exige al menos uno, válido", () => {
      expect(errorsOf({ ...VALID, emails: [] }).emails).toEqual(["Agrega al menos un correo"]);
      expect(errorsOf({ ...VALID, emails: ["no-es-correo"] })["emails.0"]).toBeDefined();
      expect(errorsOf({ ...VALID, emails: [""] })["emails.0"]).toEqual(["Escribe el correo"]);
    });

    it(`acepta ${SPEC_MAX_EMAILS} y rechaza ${SPEC_MAX_EMAILS + 1}`, () => {
      const emails = (count: number) => Array.from({ length: count }, (_, index) => `c${index}@empresa.pe`);
      expect(contactSchema.safeParse({ ...VALID, emails: emails(SPEC_MAX_EMAILS) }).success).toBe(true);
      expect(errorsOf({ ...VALID, emails: emails(SPEC_MAX_EMAILS + 1) }).emails).toBeDefined();
    });
  });

  describe("R7: sin repetidos dentro del contacto (comparando normalizados)", () => {
    it("el mismo móvil escrito distinto es repetido; se marca la repetición", () => {
      const errors = errorsOf({
        ...VALID,
        phones: [
          { prefix: "+51", number: "987654321" },
          { prefix: "+51", number: "987-654-321" },
        ],
      });
      expect(errors).toEqual({ "phones.1.number": ["Este móvil ya está en la lista"] });
    });

    it("el mismo correo con otras mayúsculas es repetido", () => {
      const errors = errorsOf({ ...VALID, emails: ["ana@empresa.pe", " ANA@empresa.pe"] });
      expect(errors).toEqual({ "emails.1": ["Este correo ya está en la lista"] });
    });
  });

  describe("R14: fijo", () => {
    it("es opcional: vacío, solo espacios o ausente → null", () => {
      expect(contactSchema.parse({ ...VALID, landlinePhone: "  " }).landlinePhone).toBeNull();
      expect(contactSchema.parse({ ...VALID, landlinePhone: undefined }).landlinePhone).toBeNull();
    });

    it("se guarda en E.164 sin el 0", () => {
      expect(contactSchema.parse({ ...VALID, landlinePhone: "01 1234567" }).landlinePhone).toBe("+5111234567");
    });

    it("rechaza un formato inválido", () => {
      expect(errorsOf({ ...VALID, landlinePhone: "123" }).landlinePhone).toBeDefined();
    });
  });

  it("rechaza tipos que no son texto (entrada manipulada)", () => {
    const errors = errorsOf({ ...VALID, dni: 12345678, emails: [42] });
    expect(errors.dni).toBeDefined();
    expect(errors["emails.0"]).toBeDefined();
  });
});

describe("photoChangeSchema (R9, R10)", () => {
  const file = (size: number, name = "foto.jpg") => new File([new Uint8Array(size)], name, { type: "image/jpeg" });
  /** Lo que envía el navegador cuando no se eligió ningún archivo. */
  const NO_FILE = new File([], "", { type: "application/octet-stream" });

  function photoErrors(input: unknown) {
    const result = photoChangeSchema.safeParse(input);
    expect(result.success).toBe(false);
    return result.success ? {} : fieldErrorsFromZod(result.error);
  }

  it("sin archivo y sin marcar «Quitar» → no se toca la foto (R10: es opcional)", () => {
    expect(photoChangeSchema.parse({ photo: NO_FILE })).toEqual({ kind: "keep" });
    expect(photoChangeSchema.parse({})).toEqual({ kind: "keep" });
    expect(photoChangeSchema.parse({ photo: "" })).toEqual({ kind: "keep" });
  });

  it("«Quitar la foto» marcada → remove", () => {
    expect(photoChangeSchema.parse({ photo: NO_FILE, removePhoto: "true" })).toEqual({ kind: "remove" });
  });

  it(`acepta exactamente ${SPEC_PHOTO_MAX_BYTES} bytes y rechaza uno más`, () => {
    const atLimit = file(SPEC_PHOTO_MAX_BYTES);
    expect(photoChangeSchema.parse({ photo: atLimit })).toEqual({ kind: "upload", file: atLimit });
    expect(photoErrors({ photo: file(SPEC_PHOTO_MAX_BYTES + 1) })).toEqual({ photo: ["La foto pesa más de 2 MB"] });
  });

  it("un archivo de 0 bytes es «sin foto», llegue con el nombre que llegue", () => {
    // Con JavaScript, React reconstruye el campo vacío como File(…, undefined): nombre "undefined".
    for (const name of ["", "undefined", "foto.jpg"]) {
      expect(photoChangeSchema.parse({ photo: new File([], name) }), name).toEqual({ kind: "keep" });
    }
    // Y no choca con «Quitar la foto»: no hay foto nueva.
    expect(photoChangeSchema.parse({ photo: new File([], "undefined"), removePhoto: "true" })).toEqual({ kind: "remove" });
  });

  it("no se puede subir una foto y quitarla a la vez", () => {
    expect(photoErrors({ photo: file(10), removePhoto: "true" }).photo).toEqual([
      "Elige una foto nueva o marca «Quitar la foto», no las dos",
    ]);
  });

  it("rechaza texto en lugar de archivo y valores raros en la casilla (entrada manipulada)", () => {
    expect(photoErrors({ photo: "/etc/passwd" }).photo).toBeDefined();
    expect(photoErrors({ photo: NO_FILE, removePhoto: "sí" }).removePhoto).toBeDefined();
  });
});
