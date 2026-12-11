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
  photoKey: null,
};

const PHOTO_A = "0190c9a0-0000-4000-8000-00000000000a.webp";
const PHOTO_B = "0190c9a0-0000-4000-8000-00000000000b.webp";

describe("diffContacts (R12)", () => {
  it("audita subir, reemplazar y quitar la foto (R10) por su nombre de archivo", () => {
    expect(diffContacts(BASE, { ...BASE, photoKey: PHOTO_A })).toEqual({ photoKey: { antes: null, despues: PHOTO_A } });
    const withPhoto = { ...BASE, photoKey: PHOTO_A };
    expect(diffContacts(withPhoto, { ...BASE, photoKey: PHOTO_B })).toEqual({ photoKey: { antes: PHOTO_A, despues: PHOTO_B } });
    expect(diffContacts(withPhoto, BASE)).toEqual({ photoKey: { antes: PHOTO_A, despues: null } });
    expect(diffContacts(withPhoto, withPhoto)).toEqual({});
  });

  it("en un alta registra todos los campos con antes = null", () => {
    const diff = diffContacts(null, BASE);
    expect(Object.keys(diff).sort()).toEqual(
      ["dni", "emails", "firstNames", "landlinePhone", "lastNames", "phones", "photoKey", "type"].sort(),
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
