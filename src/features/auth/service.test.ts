import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFailureLimiter } from "@/lib/failure-limiter";
import { hashPassword } from "@/server/password";
import { findLoginCandidate } from "./repository";
import { authenticate, LOGIN_MESSAGES } from "./service";

const MAX_FAILURES = 3;

// El límite real lee env.ts; aquí uno equivalente con un máximo pequeño.
vi.mock("@/server/rate-limit", () => ({
  loginLimiter: createFailureLimiter({ maxFailures: 3, windowMs: 60_000, lockoutMs: 60_000 }),
}));
vi.mock("./repository", () => ({ findLoginCandidate: vi.fn() }));

const findMock = vi.mocked(findLoginCandidate);
const PASSWORD = "una-clave-de-prueba";
const USER_ID = "0190c9a0-0000-7000-8000-000000000001";
let passwordHash: string;
let ipCounter = 0;
/** Cada prueba usa una IP distinta para no heredar el contador de otra. */
const freshIp = (): string => `198.51.100.${++ipCounter}`;

describe("authenticate (spec §6, §7)", () => {
  beforeEach(async () => {
    passwordHash ??= await hashPassword(PASSWORD);
    findMock.mockReset();
  });

  it("credenciales correctas → userId; busca el correo normalizado", async () => {
    findMock.mockResolvedValue({ id: USER_ID, passwordHash });
    const result = await authenticate({ email: "  Ana@Example.com ", password: PASSWORD }, freshIp());
    expect(result).toEqual({ ok: true, value: { userId: USER_ID } });
    expect(findMock).toHaveBeenCalledWith("ana@example.com");
  });

  it("contraseña incorrecta y correo inexistente → el MISMO error genérico", async () => {
    findMock.mockResolvedValue({ id: USER_ID, passwordHash });
    const wrong = await authenticate({ email: "ana@example.com", password: "otra-clave" }, freshIp());

    findMock.mockResolvedValue(null);
    const missing = await authenticate({ email: "nadie@example.com", password: PASSWORD }, freshIp());

    for (const result of [wrong, missing]) {
      expect(result).toEqual({
        ok: false,
        error: { code: "CREDENCIALES_INVALIDAS", message: LOGIN_MESSAGES.CREDENCIALES_INVALIDAS },
      });
    }
  });

  it("formato inválido → VALIDACION, sin consultar la BD ni contar como intento", async () => {
    const ip = freshIp();
    for (let i = 0; i < MAX_FAILURES + 1; i++) {
      const result = await authenticate({ email: "no-es-correo", password: "" }, ip);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe("VALIDACION");
    }
    expect(findMock).not.toHaveBeenCalled();
  });

  it("al llegar al máximo de fallos bloquea, aunque después la contraseña sea correcta", async () => {
    findMock.mockResolvedValue({ id: USER_ID, passwordHash });
    const ip = freshIp();
    for (let i = 0; i < MAX_FAILURES; i++) {
      await authenticate({ email: "ana@example.com", password: "otra-clave" }, ip);
    }
    findMock.mockClear();

    const result = await authenticate({ email: "ana@example.com", password: PASSWORD }, ip);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("DEMASIADOS_INTENTOS");
    expect(findMock).not.toHaveBeenCalled(); // bloqueado antes de tocar la BD
  });

  it("los fallos con correos inexistentes también cuentan", async () => {
    findMock.mockResolvedValue(null);
    const ip = freshIp();
    for (let i = 0; i < MAX_FAILURES; i++) {
      await authenticate({ email: "nadie@example.com", password: PASSWORD }, ip);
    }
    const result = await authenticate({ email: "nadie@example.com", password: PASSWORD }, ip);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("DEMASIADOS_INTENTOS");
  });

  it("un login correcto reinicia el contador", async () => {
    findMock.mockResolvedValue({ id: USER_ID, passwordHash });
    const ip = freshIp();
    for (let i = 0; i < MAX_FAILURES - 1; i++) {
      await authenticate({ email: "ana@example.com", password: "otra-clave" }, ip);
    }
    expect((await authenticate({ email: "ana@example.com", password: PASSWORD }, ip)).ok).toBe(true);
    for (let i = 0; i < MAX_FAILURES - 1; i++) {
      await authenticate({ email: "ana@example.com", password: "otra-clave" }, ip);
    }
    expect((await authenticate({ email: "ana@example.com", password: PASSWORD }, ip)).ok).toBe(true);
  });
});
