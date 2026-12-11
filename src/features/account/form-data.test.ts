import { describe, expect, it } from "vitest";
import {
  ACCOUNT_FIELD,
  emailFormDataToInput,
  emailFormValues,
  phonesFormDataToInput,
  phonesFormValues,
  savedPhonesToFormValues,
  toFormRowErrors,
} from "./form-data";
import { changePhonesSchema } from "./schema";

function phonesForm(rows: ReadonlyArray<readonly [string, string]>): FormData {
  const formData = new FormData();
  for (const [prefix, number] of rows) {
    formData.append(ACCOUNT_FIELD.phonePrefix, prefix);
    formData.append(ACCOUNT_FIELD.phoneNumber, number);
  }
  return formData;
}

describe("formulario de correo", () => {
  it("pasa correo y contraseña al esquema", () => {
    const formData = new FormData();
    formData.append(ACCOUNT_FIELD.email, "ana@example.com");
    formData.append(ACCOUNT_FIELD.currentPassword, "clave");
    expect(emailFormDataToInput(formData)).toEqual({ email: "ana@example.com", currentPassword: "clave" });
  });

  it("tras un error devuelve el correo escrito, nunca la contraseña", () => {
    const formData = new FormData();
    formData.append(ACCOUNT_FIELD.email, "ana@example.com");
    formData.append(ACCOUNT_FIELD.currentPassword, "clave");
    expect(emailFormValues(formData)).toEqual({ email: "ana@example.com" });
  });
});

describe("phonesFormDataToInput (R16)", () => {
  it("las dos filas llenas pasan en orden", () => {
    const { input, formRows } = phonesFormDataToInput(phonesForm([["+51", "911111111"], ["+51", "922222222"]]));
    expect(changePhonesSchema.parse(input).phones).toEqual(["+51911111111", "+51922222222"]);
    expect(formRows).toEqual([0, 1]);
  });

  it("una fila vacía (o solo espacios) es 'sin móvil': vaciar el principal deja al respaldo como principal", () => {
    const { input, formRows } = phonesFormDataToInput(phonesForm([["+51", "   "], ["+51", "922222222"]]));
    expect(changePhonesSchema.parse(input).phones).toEqual(["+51922222222"]);
    expect(formRows).toEqual([1]);
  });

  it("las dos filas vacías → lista vacía (el servidor decide si se permite: MOVIL_REQUERIDO)", () => {
    const { input } = phonesFormDataToInput(phonesForm([["+51", ""], ["+51", ""]]));
    expect(changePhonesSchema.parse(input).phones).toEqual([]);
  });

  it("un valor que no es texto no se descarta: lo rechaza el esquema", () => {
    const formData = new FormData();
    formData.append(ACCOUNT_FIELD.phonePrefix, "+51");
    formData.append(ACCOUNT_FIELD.phoneNumber, new File(["x"], "x.txt"));
    const { input } = phonesFormDataToInput(formData);
    expect(changePhonesSchema.safeParse(input).success).toBe(false);
  });
});

describe("toFormRowErrors", () => {
  it("lleva el error de cada móvil a su fila en pantalla", () => {
    expect(toFormRowErrors({ "phones.0.number": ["inválido"] }, [1])).toEqual({ "phones.1.number": ["inválido"] });
  });

  it("los errores de la lista entera y de otros campos no cambian", () => {
    expect(toFormRowErrors({ phones: ["Debes conservar al menos un móvil"], email: ["x"] }, [0])).toEqual({
      phones: ["Debes conservar al menos un móvil"],
      email: ["x"],
    });
  });
});

describe("valores del formulario de móviles", () => {
  it("precarga los guardados y completa hasta 2 filas", () => {
    expect(savedPhonesToFormValues(["+51987654321"])).toEqual({
      phones: [
        { prefix: "+51", number: "987654321" },
        { prefix: "+51", number: "" },
      ],
    });
    expect(savedPhonesToFormValues([]).phones).toHaveLength(2);
  });

  it("tras un error devuelve lo escrito, sin pasar de 2 filas", () => {
    const values = phonesFormValues(phonesForm([["+51", "9"], ["+51", "8"], ["+51", "7"]]));
    expect(values.phones).toEqual([
      { prefix: "+51", number: "9" },
      { prefix: "+51", number: "8" },
    ]);
  });
});
