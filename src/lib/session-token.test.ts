import { describe, expect, it } from "vitest";
import { generateSessionToken, hashSessionToken, isWellFormedSessionToken } from "./session-token";

describe("session-token (spec §6)", () => {
  it("genera tokens de 32 bytes en base64url (43 caracteres) y distintos cada vez", () => {
    const tokens = new Set(Array.from({ length: 100 }, generateSessionToken));
    expect(tokens.size).toBe(100);
    for (const token of tokens) {
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(Buffer.from(token, "base64url")).toHaveLength(32);
    }
  });

  it("guarda en la BD un SHA-256 hex de 64 caracteres, determinista y distinto del token", () => {
    const token = generateSessionToken();
    const hash = hashSessionToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashSessionToken(token)).toBe(hash);
    expect(hash).not.toContain(token);
  });

  it("vector conocido de SHA-256", () => {
    expect(hashSessionToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("reconoce la forma de un token y descarta basura sin tocar la BD", () => {
    expect(isWellFormedSessionToken(generateSessionToken())).toBe(true);
    for (const junk of ["", "basura", "a".repeat(42), "a".repeat(44), `${"a".repeat(42)}=`, `${"a".repeat(42)}+`]) {
      expect(isWellFormedSessionToken(junk)).toBe(false);
    }
  });
});
