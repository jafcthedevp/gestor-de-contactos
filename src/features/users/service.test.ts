import { beforeEach, describe, expect, it, vi } from "vitest";
import { ok } from "@/lib/result";
import { verifyPassword } from "@/server/password";
import { insertUser } from "./repository";
import { createUser } from "./service";

// La BD se prueba en el job de integración; aquí solo la lógica del servicio.
vi.mock("./repository", () => ({ insertUser: vi.fn() }));
const insertUserMock = vi.mocked(insertUser);

const VALID_INPUT = {
  email: "  Prueba@Example.com ",
  name: "Usuario  de Prueba",
  password: "una-clave-de-prueba",
} as const;

describe("createUser", () => {
  beforeEach(() => {
    insertUserMock.mockReset();
  });

  it("normaliza, guarda solo el hash argon2id y devuelve el DTO", async () => {
    const dto = { id: "0190c9a0-0000-7000-8000-000000000000", email: "prueba@example.com", name: "Usuario de Prueba" };
    insertUserMock.mockResolvedValue(ok(dto));

    const result = await createUser(VALID_INPUT);

    expect(result).toEqual(ok(dto));
    expect(insertUserMock).toHaveBeenCalledOnce();
    const row = insertUserMock.mock.calls[0]?.[0];
    expect(row?.email).toBe("prueba@example.com");
    expect(row?.name).toBe("Usuario de Prueba");
    expect(row).not.toHaveProperty("password");
    expect(row?.passwordHash.startsWith("$argon2id$")).toBe(true);
    await expect(verifyPassword(row?.passwordHash ?? "", VALID_INPUT.password)).resolves.toBe(true);
  });

  it("devuelve VALIDACION con los campos que fallan y no toca la BD", async () => {
    const result = await createUser({ email: "no-es-correo", name: "A", password: "corta" });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("VALIDACION");
    expect(Object.keys(result.error.fieldErrors ?? {}).sort()).toEqual(["email", "name", "password"]);
    expect(insertUserMock).not.toHaveBeenCalled();
  });

  it("rechaza una entrada que no es objeto", async () => {
    const result = await createUser("texto");
    expect(result.ok).toBe(false);
    expect(insertUserMock).not.toHaveBeenCalled();
  });

  it("propaga EMAIL_DUPLICADO del repositorio", async () => {
    insertUserMock.mockResolvedValue({
      ok: false,
      error: { code: "EMAIL_DUPLICADO", message: "Ya existe un usuario con ese correo" },
    });

    const result = await createUser(VALID_INPUT);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("EMAIL_DUPLICADO");
  });
});
