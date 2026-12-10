import { describe, expect, it } from "vitest";
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USER_NAME_MAX_LENGTH,
  passwordSchema,
  userEmailSchema,
  userNameSchema,
} from "./user-fields";

describe("userEmailSchema", () => {
  it("recorta espacios y guarda en minúsculas", () => {
    expect(userEmailSchema.parse("  Ana.Perez@Example.COM ")).toBe("ana.perez@example.com");
  });

  it.each(["", "ana", "ana@", "@example.com", "ana perez@example.com"])(
    "rechaza %j",
    (value) => {
      expect(userEmailSchema.safeParse(value).success).toBe(false);
    },
  );

  it(`rechaza más de ${EMAIL_MAX_LENGTH} caracteres`, () => {
    const domain = "@example.com";
    const tooLong = "a".repeat(EMAIL_MAX_LENGTH - domain.length + 1) + domain;
    expect(userEmailSchema.safeParse(tooLong).success).toBe(false);
  });

  it("rechaza lo que no es texto", () => {
    expect(userEmailSchema.safeParse(42).success).toBe(false);
  });
});

describe("passwordSchema (spec §6)", () => {
  it(`rechaza ${PASSWORD_MIN_LENGTH - 1} caracteres`, () => {
    expect(passwordSchema.safeParse("a".repeat(PASSWORD_MIN_LENGTH - 1)).success).toBe(false);
  });

  it(`acepta ${PASSWORD_MIN_LENGTH} caracteres`, () => {
    expect(passwordSchema.safeParse("a".repeat(PASSWORD_MIN_LENGTH)).success).toBe(true);
  });

  it(`acepta ${PASSWORD_MAX_LENGTH} y rechaza ${PASSWORD_MAX_LENGTH + 1} caracteres`, () => {
    expect(passwordSchema.safeParse("a".repeat(PASSWORD_MAX_LENGTH)).success).toBe(true);
    expect(passwordSchema.safeParse("a".repeat(PASSWORD_MAX_LENGTH + 1)).success).toBe(false);
  });

  it("no recorta: los espacios cuentan y se conservan", () => {
    const withSpaces = "  clave con espacios  ";
    expect(passwordSchema.parse(withSpaces)).toBe(withSpaces);
    // 9 caracteres visibles + espacios = válida; recortarla la dejaría corta.
    expect(passwordSchema.safeParse(" 123456789").success).toBe(true);
  });
});

describe("userNameSchema", () => {
  it("recorta y colapsa espacios", () => {
    expect(userNameSchema.parse("  Ana   María  ")).toBe("Ana María");
  });

  it("rechaza un nombre de 1 carácter (después de recortar)", () => {
    expect(userNameSchema.safeParse("  A  ").success).toBe(false);
  });

  it(`rechaza más de ${USER_NAME_MAX_LENGTH} caracteres`, () => {
    expect(userNameSchema.safeParse("a".repeat(USER_NAME_MAX_LENGTH + 1)).success).toBe(false);
  });
});
