import { describe, expect, it } from "vitest";
import { MS_PER_DAY, evaluateSession, sessionExpiry, type SessionPolicy } from "./session-policy";

// Spec §6: 30 días, se renueva si quedan menos de 15.
const POLICY: SessionPolicy = { ttlMs: 30 * MS_PER_DAY, renewThresholdMs: 15 * MS_PER_DAY };
const NOW = new Date("2026-12-10T12:00:00.000Z");
const inDays = (days: number): Date => new Date(NOW.getTime() + days * MS_PER_DAY);

describe("session-policy (spec §6)", () => {
  it("una sesión nueva vence en 30 días", () => {
    expect(sessionExpiry(NOW, POLICY)).toEqual(inDays(30));
  });

  it("con 15 días o más restantes es válida y no se renueva", () => {
    expect(evaluateSession(inDays(30), NOW, POLICY)).toBe("valid");
    expect(evaluateSession(inDays(15), NOW, POLICY)).toBe("valid");
  });

  it("con menos de 15 días restantes se renueva (expiración deslizante)", () => {
    expect(evaluateSession(new Date(inDays(15).getTime() - 1), NOW, POLICY)).toBe("renew");
    expect(evaluateSession(inDays(1), NOW, POLICY)).toBe("renew");
  });

  it("vencida justo en el instante o antes", () => {
    expect(evaluateSession(NOW, NOW, POLICY)).toBe("expired");
    expect(evaluateSession(inDays(-1), NOW, POLICY)).toBe("expired");
  });
});
