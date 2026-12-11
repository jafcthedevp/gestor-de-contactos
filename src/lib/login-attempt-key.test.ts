import { describe, expect, it } from "vitest";
import { loginAttemptKey } from "./login-attempt-key";

describe("loginAttemptKey (spec §6, §7)", () => {
  it("la misma pareja correo + IP da la misma clave", () => {
    expect(loginAttemptKey("ana@example.com", "198.51.100.1")).toBe(loginAttemptKey("ana@example.com", "198.51.100.1"));
  });

  it("otro correo u otra IP dan otra clave", () => {
    const base = loginAttemptKey("ana@example.com", "198.51.100.1");
    expect(loginAttemptKey("ana@example.com", "198.51.100.2")).not.toBe(base);
    expect(loginAttemptKey("eva@example.com", "198.51.100.1")).not.toBe(base);
  });

  it("no se puede fabricar la clave de otra pareja moviendo el separador", () => {
    expect(loginAttemptKey("a,b", "c")).not.toBe(loginAttemptKey("a", "b,c"));
    expect(loginAttemptKey('a","b', "c")).not.toBe(loginAttemptKey("a", 'b","c'));
  });
});
