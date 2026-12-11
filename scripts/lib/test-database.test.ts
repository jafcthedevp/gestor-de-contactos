import { describe, expect, it } from "vitest";
import { resolveTestDatabase } from "./test-database";

const DEV = "postgresql://gestor:clave@localhost:5432/gestor_contactos?schema=public";
const TEST = "postgresql://gestor:clave@localhost:5432/gestor_contactos_test?schema=public";

describe("resolveTestDatabase", () => {
  it("devuelve la BD de pruebas y la URL de mantenimiento en el mismo servidor", () => {
    const db = resolveTestDatabase({ DATABASE_URL: DEV, TEST_DATABASE_URL: TEST });
    expect(db.name).toBe("gestor_contactos_test");
    expect(db.url).toBe(TEST);
    expect(db.maintenanceUrl).toBe("postgresql://gestor:clave@localhost:5432/postgres");
  });

  it("exige TEST_DATABASE_URL", () => {
    expect(() => resolveTestDatabase({ DATABASE_URL: DEV })).toThrow(/TEST_DATABASE_URL/);
  });

  it("se niega si la BD no termina en _test (el reset la borra entera)", () => {
    expect(() => resolveTestDatabase({ DATABASE_URL: DEV, TEST_DATABASE_URL: DEV })).toThrow(/_test/);
    const otra = "postgresql://gestor:clave@localhost:5432/produccion?schema=public";
    expect(() => resolveTestDatabase({ DATABASE_URL: DEV, TEST_DATABASE_URL: otra })).toThrow(/_test/);
  });

  it("se niega si es la misma BD que DATABASE_URL, aunque termine en _test", () => {
    expect(() => resolveTestDatabase({ DATABASE_URL: TEST, TEST_DATABASE_URL: TEST })).toThrow(/misma BD/);
  });

  it("acepta el mismo nombre en otro servidor", () => {
    const otherServer = "postgresql://gestor:clave@localhost:5433/gestor_contactos_test";
    expect(resolveTestDatabase({ DATABASE_URL: TEST, TEST_DATABASE_URL: otherServer }).name).toBe(
      "gestor_contactos_test",
    );
  });

  it.each([
    ["gestor-contactos_test", "guion"],
    ["Gestor_test", "mayúsculas"],
    ['x"; DROP DATABASE y; --_test', "inyección"],
  ])("rechaza nombres que no son identificadores simples: %j (%s)", (name) => {
    const url = `postgresql://gestor:clave@localhost:5432/${encodeURIComponent(name)}`;
    expect(() => resolveTestDatabase({ DATABASE_URL: DEV, TEST_DATABASE_URL: url })).toThrow(/_test/);
  });

  it("rechaza URLs que no son de Postgres", () => {
    expect(() =>
      resolveTestDatabase({ DATABASE_URL: DEV, TEST_DATABASE_URL: "mysql://x@localhost/gestor_test" }),
    ).toThrow(/postgresql/);
  });
});
