import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFailureLimiter } from "@/lib/failure-limiter";
import { loginAttemptKey } from "@/lib/login-attempt-key";
import { err, ok } from "@/lib/result";
import { hashPassword } from "@/server/password";
import { loginLimiter } from "@/server/rate-limit";
import { findPasswordCheck, replaceUserPhones, updateEmailClosingOtherSessions } from "./repository";
import { ACCOUNT_MESSAGES, changeEmail, changePhones } from "./service";

const MAX_FAILURES = 3;

// El límite real lee env.ts; aquí uno equivalente con un máximo pequeño. Es el MISMO objeto que
// usaría el login: así se prueba que ambos comparten contador.
vi.mock("@/server/rate-limit", () => ({
  loginLimiter: createFailureLimiter({ maxFailures: 3, windowMs: 60_000, lockoutMs: 60_000 }),
}));
// La BD se prueba en repository.int.test.ts; aquí solo la lógica del servicio.
vi.mock("./repository", () => ({
  findAccount: vi.fn(),
  findPasswordCheck: vi.fn(),
  updateEmailClosingOtherSessions: vi.fn(),
  replaceUserPhones: vi.fn(),
}));

const findMock = vi.mocked(findPasswordCheck);
const updateEmailMock = vi.mocked(updateEmailClosingOtherSessions);
const replaceMock = vi.mocked(replaceUserPhones);

const USER_ID = "0190c9a0-0000-7000-8000-000000000001";
const SESSION_ID = "0190c9a0-0000-7000-8000-000000000002";
const CURRENT_EMAIL = "ana@example.com";
const PASSWORD = "una-clave-de-prueba";
let passwordHash: string;
let ipCounter = 0;
/** Cada prueba usa una IP distinta para no heredar el contador de otra. */
const freshIp = (): string => `198.51.100.${++ipCounter}`;

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(() => {
  vi.clearAllMocks();
  findMock.mockResolvedValue({ email: CURRENT_EMAIL, passwordHash });
  updateEmailMock.mockResolvedValue(ok(undefined));
  replaceMock.mockResolvedValue(ok(undefined));
});

describe("changeEmail (R16, spec §6)", () => {
  it("con la contraseña correcta guarda el correo normalizado y conserva la sesión actual", async () => {
    const result = await changeEmail({ email: " Nuevo@Example.COM ", currentPassword: PASSWORD }, USER_ID, SESSION_ID, freshIp());
    expect(result).toEqual(ok(undefined));
    expect(updateEmailMock).toHaveBeenCalledWith(USER_ID, "nuevo@example.com", SESSION_ID);
  });

  it("contraseña incorrecta → CONTRASENA_INCORRECTA en el campo, sin guardar", async () => {
    const result = await changeEmail({ email: "nuevo@example.com", currentPassword: "otra-clave" }, USER_ID, SESSION_ID, freshIp());
    expect(result).toEqual(
      err("CONTRASENA_INCORRECTA", ACCOUNT_MESSAGES.CONTRASENA_INCORRECTA, {
        currentPassword: [ACCOUNT_MESSAGES.CONTRASENA_INCORRECTA],
      }),
    );
    expect(updateEmailMock).not.toHaveBeenCalled();
  });

  it("sin contraseña → VALIDACION, sin consultar la BD ni contar como intento", async () => {
    const ip = freshIp();
    const result = await changeEmail({ email: "nuevo@example.com", currentPassword: "" }, USER_ID, SESSION_ID, ip);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.fieldErrors?.currentPassword).toBeDefined();
    expect(findMock).not.toHaveBeenCalled();
    expect(loginLimiter.isBlocked(loginAttemptKey(CURRENT_EMAIL, ip))).toBe(false);
  });

  it("el mismo correo que ya tiene → VALIDACION en el campo, sin pedir la contraseña", async () => {
    const result = await changeEmail({ email: "ANA@example.com", currentPassword: "lo-que-sea" }, USER_ID, SESSION_ID, freshIp());
    expect(result).toEqual(err("VALIDACION", "Revisa los campos marcados", { email: [ACCOUNT_MESSAGES.SAME_EMAIL] }));
    expect(updateEmailMock).not.toHaveBeenCalled();
  });

  it("los fallos cuentan en el contador del login (correo actual + IP) y lo bloquean", async () => {
    const ip = freshIp();
    for (let i = 0; i < MAX_FAILURES; i++) {
      await changeEmail({ email: "nuevo@example.com", currentPassword: "otra-clave" }, USER_ID, SESSION_ID, ip);
    }
    // El login, que usa la misma clave, también queda bloqueado para esa pareja.
    expect(loginLimiter.isBlocked(loginAttemptKey(CURRENT_EMAIL, ip))).toBe(true);
  });

  it("con la pareja bloqueada (p. ej. por el login) rechaza aunque la contraseña sea correcta", async () => {
    const ip = freshIp();
    // Fallos hechos en el login: misma clave.
    for (let i = 0; i < MAX_FAILURES; i++) loginLimiter.registerFailure(loginAttemptKey(CURRENT_EMAIL, ip));

    const result = await changeEmail({ email: "nuevo@example.com", currentPassword: PASSWORD }, USER_ID, SESSION_ID, ip);
    expect(result).toEqual(err("DEMASIADOS_INTENTOS", ACCOUNT_MESSAGES.DEMASIADOS_INTENTOS));
    expect(updateEmailMock).not.toHaveBeenCalled();
  });

  it("una contraseña correcta reinicia el contador, como un login correcto", async () => {
    const ip = freshIp();
    const key = loginAttemptKey(CURRENT_EMAIL, ip);
    for (let i = 0; i < MAX_FAILURES - 1; i++) loginLimiter.registerFailure(key);

    await changeEmail({ email: "nuevo@example.com", currentPassword: PASSWORD }, USER_ID, SESSION_ID, ip);
    // Tras el reinicio, otros MAX_FAILURES - 1 fallos no bastan para bloquear.
    for (let i = 0; i < MAX_FAILURES - 1; i++) loginLimiter.registerFailure(key);
    expect(loginLimiter.isBlocked(key)).toBe(false);
  });

  it("otra IP tiene su propio contador (se bloquea la pareja, no la cuenta)", async () => {
    const blockedIp = freshIp();
    for (let i = 0; i < MAX_FAILURES; i++) loginLimiter.registerFailure(loginAttemptKey(CURRENT_EMAIL, blockedIp));

    const result = await changeEmail({ email: "nuevo@example.com", currentPassword: PASSWORD }, USER_ID, SESSION_ID, freshIp());
    expect(result.ok).toBe(true);
  });

  it("propaga EMAIL_DUPLICADO del repositorio (índice único)", async () => {
    const duplicated = err("EMAIL_DUPLICADO", "Otro usuario ya tiene este correo", { email: ["Otro usuario ya tiene este correo"] });
    updateEmailMock.mockResolvedValue(duplicated);
    const result = await changeEmail({ email: "eva@example.com", currentPassword: PASSWORD }, USER_ID, SESSION_ID, freshIp());
    expect(result).toEqual(duplicated);
  });

  it("si el usuario ya no existe es un error inesperado: se lanza", async () => {
    findMock.mockResolvedValue(null);
    await expect(
      changeEmail({ email: "nuevo@example.com", currentPassword: PASSWORD }, USER_ID, SESSION_ID, freshIp()),
    ).rejects.toThrow("user_not_found");
  });
});

describe("changePhones (R16)", () => {
  it("guarda los móviles en E.164 y en orden, sin pedir contraseña", async () => {
    const result = await changePhones(
      { phones: [{ prefix: "+51", number: "912 345 678" }, { prefix: "+51", number: "987654321" }] },
      USER_ID,
    );
    expect(result).toEqual(ok(undefined));
    expect(replaceMock).toHaveBeenCalledWith(USER_ID, ["+51912345678", "+51987654321"]);
  });

  it("datos inválidos → VALIDACION por fila, sin tocar la BD", async () => {
    const result = await changePhones({ phones: [{ prefix: "+51", number: "812345678" }] }, USER_ID);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.fieldErrors?.["phones.0.number"]).toBeDefined();
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it("propaga MOVIL_REQUERIDO y TELEFONO_DUPLICADO del repositorio", async () => {
    for (const failure of [
      err("MOVIL_REQUERIDO", "Debes conservar al menos un móvil"),
      err("TELEFONO_DUPLICADO", "Otro usuario ya tiene este móvil"),
    ]) {
      replaceMock.mockResolvedValue(failure);
      await expect(changePhones({ phones: [] }, USER_ID)).resolves.toEqual(failure);
    }
  });
});
