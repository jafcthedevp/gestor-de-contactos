import { describe, expect, it } from "vitest";
import {
  formatMobileForDisplay,
  landlineForDisplay,
  parseLandline,
  parseMobileNumber,
  splitMobileE164,
} from "./peru-phone";

describe("parseMobileNumber (R5)", () => {
  it.each([
    ["987654321", "+51987654321"],
    ["987 654 321", "+51987654321"],
    ["987-654-321", "+51987654321"],
    [" 987654321 ", "+51987654321"],
  ])("acepta %j → %s", (raw, e164) => {
    expect(parseMobileNumber("+51", raw)).toEqual({ ok: true, e164 });
  });

  it("rechaza un número con + (el prefijo va en el selector) y no lo re-interpreta", () => {
    const result = parseMobileNumber("+51", "+51987654321");
    expect(result).toEqual({ ok: false, message: expect.stringContaining("selector") });
  });

  it.each([
    ["", "vacío"],
    ["98765432", "8 dígitos"],
    ["9876543210", "10 dígitos"],
    ["887654321", "no empieza en 9"],
    ["51987654321", "trae el 51 pegado"],
    ["98765432a", "letras"],
    ["９87654321", "dígito de ancho completo"],
  ])("rechaza %j (%s)", (raw) => {
    expect(parseMobileNumber("+51", raw).ok).toBe(false);
  });
});

describe("splitMobileE164", () => {
  it("separa el prefijo conocido", () => {
    expect(splitMobileE164("+51987654321")).toEqual({ prefix: "+51", number: "987654321" });
  });

  it("devuelve null si el prefijo no está en la lista", () => {
    expect(splitMobileE164("+34612345678")).toBeNull();
  });
});

describe("parseLandline (R14)", () => {
  it.each([
    ["01 1234567", "+5111234567"],
    ["011234567", "+5111234567"],
    ["11234567", "+5111234567"],
    ["01-123-4567", "+5111234567"],
    ["044 123456", "+5144123456"],
    ["44123456", "+5144123456"],
    ["041123456", "+5141123456"],
    ["084123456", "+5184123456"],
  ])("acepta %j → %s", (raw, e164) => {
    expect(parseLandline(raw)).toEqual({ ok: true, e164 });
  });

  it.each([
    ["1234567", "Lima con 6 dígitos de abonado"],
    ["0112345678", "Lima con 8 dígitos de abonado"],
    ["040123456", "código de área 40 (fuera de 41–84)"],
    ["085123456", "código de área 85 (fuera de 41–84)"],
    ["04412345", "provincia con 5 dígitos"],
    ["987654321", "un móvil no es un fijo"],
    ["+5111234567", "con +"],
    ["00 1234567", "dos ceros"],
    ["abc", "letras"],
  ])("rechaza %j (%s)", (raw) => {
    expect(parseLandline(raw).ok).toBe(false);
  });
});

describe("landlineForDisplay", () => {
  it("lo muestra como se marca dentro del país", () => {
    expect(landlineForDisplay("+5111234567")).toBe("01 1234567");
    expect(landlineForDisplay("+5144123456")).toBe("044 123456");
  });

  it("lo que muestra se puede volver a guardar igual", () => {
    for (const e164 of ["+5111234567", "+5144123456"]) {
      expect(parseLandline(landlineForDisplay(e164))).toEqual({ ok: true, e164 });
    }
  });
});

describe("formatMobileForDisplay", () => {
  it("agrupa de 3 en 3 tras el prefijo", () => {
    expect(formatMobileForDisplay("+51987654321")).toBe("+51 987 654 321");
  });
});
