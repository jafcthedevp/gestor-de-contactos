import { describe, expect, it } from "vitest";
import { dniSchema, maskDni } from "./dni";

describe("dniSchema (R2)", () => {
  it("acepta 8 dígitos y recorta espacios alrededor", () => {
    expect(dniSchema.parse("01234567")).toBe("01234567");
    expect(dniSchema.parse(" 12345678 ")).toBe("12345678");
  });

  it.each([
    ["", "vacío"],
    ["1234567", "7 dígitos"],
    ["123456789", "9 dígitos"],
    ["1234 5678", "espacio interno"],
    ["1234567a", "letra"],
    ["١٢٣٤٥٦٧٨", "dígitos arábigos orientales"],
  ])("rechaza %j (%s)", (raw) => {
    expect(dniSchema.safeParse(raw).success).toBe(false);
  });
});

describe("maskDni (spec §7)", () => {
  it("deja ver solo los últimos 4 dígitos", () => {
    expect(maskDni("12345678")).toBe("****5678");
  });
});
