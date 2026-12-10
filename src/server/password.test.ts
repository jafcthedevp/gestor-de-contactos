import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

const PASSWORD = "una-clave-de-prueba";

describe("password (spec §6: argon2id)", () => {
  it("genera un hash argon2id que no contiene la contraseña", async () => {
    const passwordHash = await hashPassword(PASSWORD);
    expect(passwordHash.startsWith("$argon2id$")).toBe(true);
    expect(passwordHash).not.toContain(PASSWORD);
  });

  it("verifica la contraseña correcta y rechaza una distinta", async () => {
    const passwordHash = await hashPassword(PASSWORD);
    await expect(verifyPassword(passwordHash, PASSWORD)).resolves.toBe(true);
    await expect(verifyPassword(passwordHash, `${PASSWORD}x`)).resolves.toBe(false);
  });

  it("usa una sal distinta en cada hash", async () => {
    const [first, second] = await Promise.all([hashPassword(PASSWORD), hashPassword(PASSWORD)]);
    expect(first).not.toBe(second);
  });

  it("lanza ante un hash con formato inválido (es un bug, no un login fallido)", async () => {
    await expect(verifyPassword("no-es-un-hash", PASSWORD)).rejects.toThrow();
  });
});
