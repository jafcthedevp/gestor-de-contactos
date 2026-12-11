import { describe, expect, it } from "vitest";
import { CONTACT_FIELD, contactFormDataToInput } from "./form-data";
import { contactSchema } from "./schema";

function formWith(entries: ReadonlyArray<readonly [string, string | Blob]>): FormData {
  const formData = new FormData();
  for (const [name, value] of entries) formData.append(name, value);
  return formData;
}

describe("contactFormDataToInput", () => {
  it("junta prefijo y número de cada fila por posición, y el resultado pasa el esquema", () => {
    const formData = formWith([
      [CONTACT_FIELD.type, "PROVEEDOR"],
      [CONTACT_FIELD.firstNames, "Ana"],
      [CONTACT_FIELD.lastNames, "Pérez"],
      [CONTACT_FIELD.dni, "12345678"],
      [CONTACT_FIELD.phonePrefix, "+51"],
      [CONTACT_FIELD.phoneNumber, "987654321"],
      [CONTACT_FIELD.phonePrefix, "+51"],
      [CONTACT_FIELD.phoneNumber, "912345678"],
      [CONTACT_FIELD.email, "ana@empresa.pe"],
      [CONTACT_FIELD.landlinePhone, ""],
    ]);

    const input = contactFormDataToInput(formData);

    expect(input).toMatchObject({
      phones: [
        { prefix: "+51", number: "987654321" },
        { prefix: "+51", number: "912345678" },
      ],
      emails: ["ana@empresa.pe"],
    });
    expect(contactSchema.parse(input).phones).toEqual(["+51987654321", "+51912345678"]);
  });

  it("una fila sin prefijo queda incompleta y el esquema la rechaza", () => {
    const input = contactFormDataToInput(formWith([[CONTACT_FIELD.phoneNumber, "987654321"]]));
    expect(input).toMatchObject({ phones: [{ prefix: undefined, number: "987654321" }] });
  });

  it("un archivo donde se esperaba texto llega tal cual y el esquema lo rechaza", () => {
    const input = contactFormDataToInput(formWith([[CONTACT_FIELD.dni, new Blob(["x"])]]));
    const result = contactSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues.some((issue) => issue.path[0] === "dni")).toBe(true);
  });
});
