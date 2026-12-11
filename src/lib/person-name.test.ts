import { describe, expect, it } from "vitest";
import { personNameSchema } from "./person-name";

/** R1, escrito como literal: si alguien cambia la constante del código, esta prueba debe fallar. */
const SPEC_MAX_LENGTH = 80;

describe("personNameSchema (R1)", () => {
  it.each([
    ["José María", "José María"],
    ["  Peña   Núñez ", "Peña Núñez"],
    ["O'Brien", "O'Brien"],
    ["D’Angelo", "D'Angelo"],
    ["María-José", "María-José"],
    ["Müller", "Müller"],
    ["François", "François"],
    ["Al", "Al"],
  ])("acepta %j → %j", (raw, expected) => {
    expect(personNameSchema.parse(raw)).toBe(expected);
  });

  it("une una tilde escrita aparte (NFD) con su letra", () => {
    expect(personNameSchema.parse("José")).toBe("José");
  });

  it.each([
    ["", "vacío"],
    ["   ", "solo espacios"],
    ["A", "1 carácter"],
    ["Ana2", "dígitos"],
    ["Ana_Pérez", "símbolos"],
    ["Ana.", "punto"],
    ["-Ana", "empieza con guion"],
    ["Ana'", "termina con apóstrofo"],
    ["Иван", "otro alfabeto"],
    ["<script>", "HTML"],
    ["Ana--María", "dos guiones"],
    ["O''Brien", "dos apóstrofos"],
    ["Ana-'María", "guion y apóstrofo"],
    ["Ana - María", "guion entre espacios"],
    ["D' Angelo", "apóstrofo y espacio"],
  ])("rechaza %j (%s)", (raw) => {
    expect(personNameSchema.safeParse(raw).success).toBe(false);
  });

  it("un campo vacío da un solo mensaje claro", () => {
    const result = personNameSchema.safeParse("  ");
    expect(result.error?.issues.map((issue) => issue.message)).toEqual(["Campo obligatorio"]);
  });

  it(`rechaza más de ${SPEC_MAX_LENGTH} caracteres (después de colapsar espacios)`, () => {
    expect(personNameSchema.safeParse("a".repeat(SPEC_MAX_LENGTH)).success).toBe(true);
    expect(personNameSchema.safeParse("a".repeat(SPEC_MAX_LENGTH + 1)).success).toBe(false);
    expect(personNameSchema.safeParse(` ${"a".repeat(SPEC_MAX_LENGTH)}   `).success).toBe(true);
  });
});
