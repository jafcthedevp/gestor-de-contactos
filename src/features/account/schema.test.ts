import { describe, expect, it } from "vitest";
import {
  PHONE_REPEATED_MESSAGE,
  USER_MAX_MOBILE_PHONES,
  changeEmailSchema,
  changePhonesSchema,
  keepsRequiredMobile,
} from "./schema";

const mobile = (number: string) => ({ prefix: "+51", number });

describe("changeEmailSchema (R16)", () => {
  it("normaliza el correo a minúsculas y sin espacios", () => {
    const parsed = changeEmailSchema.parse({ email: "  Ana@Example.PE ", currentPassword: "x" });
    expect(parsed.email).toBe("ana@example.pe");
  });

  it("la contraseña no se recorta: los espacios cuentan (spec §6)", () => {
    const parsed = changeEmailSchema.parse({ email: "ana@example.pe", currentPassword: "  clave  " });
    expect(parsed.currentPassword).toBe("  clave  ");
  });

  it("exige la contraseña actual", () => {
    const result = changeEmailSchema.safeParse({ email: "ana@example.pe", currentPassword: "" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["currentPassword"]);
  });

  it("rechaza un correo inválido", () => {
    expect(changeEmailSchema.safeParse({ email: "no-es-correo", currentPassword: "x" }).success).toBe(false);
  });
});

describe("changePhonesSchema (R16 + R5)", () => {
  it("convierte a E.164 y conserva el orden (el primero es el principal)", () => {
    const parsed = changePhonesSchema.parse({ phones: [mobile("912 345 678"), mobile("987-654-321")] });
    expect(parsed.phones).toEqual(["+51912345678", "+51987654321"]);
  });

  it("acepta la lista vacía: el mínimo depende de lo guardado y lo revisa el servidor", () => {
    expect(changePhonesSchema.parse({ phones: [] }).phones).toEqual([]);
  });

  it(`máximo ${USER_MAX_MOBILE_PHONES} móviles`, () => {
    const result = changePhonesSchema.safeParse({
      phones: [mobile("911111111"), mobile("922222222"), mobile("933333333")],
    });
    expect(result.success).toBe(false);
  });

  it("los dos móviles no pueden ser el mismo número, comparando ya normalizados", () => {
    const result = changePhonesSchema.safeParse({ phones: [mobile("987 654 321"), mobile("987-654-321")] });
    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      expect.objectContaining({ path: ["phones", 1, "number"], message: PHONE_REPEATED_MESSAGE }),
    ]);
  });

  it("mismo formato que R5: 9 dígitos que empiezan en 9, prefijo de la lista y sin `+` en el número", () => {
    for (const phone of [mobile("812345678"), mobile("98765432"), mobile("+51987654321"), { prefix: "+1", number: "987654321" }]) {
      expect(changePhonesSchema.safeParse({ phones: [phone] }).success).toBe(false);
    }
  });
});

describe("keepsRequiredMobile (R16)", () => {
  it("sin móviles guardados puede seguir sin móviles (usuario recién creado)", () => {
    expect(keepsRequiredMobile(0, 0)).toBe(true);
  });

  it("con móviles guardados no puede quedarse sin ninguno", () => {
    expect(keepsRequiredMobile(1, 0)).toBe(false);
    expect(keepsRequiredMobile(2, 0)).toBe(false);
  });

  it("puede eliminar uno mientras le quede otro, o reemplazarlo", () => {
    expect(keepsRequiredMobile(2, 1)).toBe(true);
    expect(keepsRequiredMobile(1, 1)).toBe(true);
    expect(keepsRequiredMobile(0, 1)).toBe(true);
  });
});
