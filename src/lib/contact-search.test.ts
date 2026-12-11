import { describe, expect, it } from "vitest";
import { buildSearchName, parseContactSearch } from "./contact-search";

describe("buildSearchName (spec §3)", () => {
  it("une nombres y apellidos en minúsculas, sin tildes y con la ñ como n", () => {
    expect(buildSearchName("José Ángel", "Peña Müller")).toBe("jose angel pena muller");
  });
});

describe("parseContactSearch (spec §5)", () => {
  it("devuelve null si no hay nada que buscar", () => {
    expect(parseContactSearch("")).toBeNull();
    expect(parseContactSearch("   ")).toBeNull();
  });

  it("parte el nombre en palabras normalizadas, en cualquier orden", () => {
    const criteria = parseContactSearch("  PÉREZ   josé ");
    expect(criteria?.nameWords).toEqual(["perez", "jose"]);
    expect(criteria?.dniDigits).toBeNull();
    expect(criteria?.mobileDigits).toBeNull();
    expect(criteria?.landlineDigits).toBeNull();
  });

  it("compara el correo en minúsculas", () => {
    expect(parseContactSearch("Ana@Empresa.PE")?.emailFragment).toBe("ana@empresa.pe");
  });

  it("si son dígitos busca también en DNI, móvil y fijo", () => {
    expect(parseContactSearch("987 654-321")).toMatchObject({
      dniDigits: "987654321",
      mobileDigits: "987654321",
      landlineDigits: "987654321",
    });
  });

  it("quita el + solo para teléfonos (el DNI no lleva +)", () => {
    expect(parseContactSearch("+51 987")).toMatchObject({ dniDigits: null, mobileDigits: "51987" });
  });

  it("quita un 0 inicial solo para el fijo, porque se guarda sin él (R14)", () => {
    expect(parseContactSearch("01 1234567")).toMatchObject({
      dniDigits: "011234567",
      mobileDigits: "011234567",
      landlineDigits: "11234567",
    });
  });

  it("un 0 solo no busca en el fijo", () => {
    expect(parseContactSearch("0")?.landlineDigits).toBeNull();
  });
});
