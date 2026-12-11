import { describe, expect, it } from "vitest";
import { deletionDiff, diffContacts, type AuditedContact } from "./audit-diff";

const BASE: AuditedContact = {
  type: "CLIENTE",
  firstNames: "Ana",
  lastNames: "Pérez",
  dni: "12345678",
  phones: ["+51987654321"],
  emails: ["ana@empresa.pe"],
  landlinePhone: null,
};

describe("diffContacts (R12)", () => {
  it("en un alta registra todos los campos con antes = null", () => {
    const diff = diffContacts(null, BASE);
    expect(Object.keys(diff).sort()).toEqual(
      ["dni", "emails", "firstNames", "landlinePhone", "lastNames", "phones", "type"].sort(),
    );
    expect(diff.dni).toEqual({ antes: null, despues: "12345678" });
  });

  it("en una edición registra solo lo que cambió", () => {
    const diff = diffContacts(BASE, { ...BASE, lastNames: "Gómez", landlinePhone: "+5111234567" });
    expect(diff).toEqual({
      lastNames: { antes: "Pérez", despues: "Gómez" },
      landlinePhone: { antes: null, despues: "+5111234567" },
    });
  });

  it("sin cambios devuelve un diff vacío", () => {
    expect(diffContacts(BASE, { ...BASE, phones: ["+51987654321"] })).toEqual({});
  });

  it("compara listas por contenido y orden (el orden define el principal)", () => {
    const before = { ...BASE, phones: ["+51987654321", "+51912345678"] };
    expect(diffContacts(before, { ...before, phones: ["+51912345678", "+51987654321"] })).toHaveProperty("phones");
    expect(diffContacts(before, { ...before, phones: ["+51987654321"] })).toHaveProperty("phones");
  });
});

describe("deletionDiff (R11 + R12)", () => {
  it("registra el cambio de deletedAt", () => {
    const at = new Date("2026-12-10T12:00:00.000Z");
    expect(deletionDiff(at)).toEqual({ deletedAt: { antes: null, despues: "2026-12-10T12:00:00.000Z" } });
  });
});
