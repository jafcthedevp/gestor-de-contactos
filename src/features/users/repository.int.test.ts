import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { insertUser } from "./repository";

// Contra Postgres real: el duplicado lo detecta el índice único, no un SELECT previo.
const email = `repo-${randomUUID()}@example.com`;

afterAll(async () => {
  await db.user.deleteMany({ where: { email } });
  await db.$disconnect();
});

describe("insertUser contra Postgres", () => {
  it("crea el usuario y devuelve el DTO sin passwordHash", async () => {
    const result = await insertUser({ email, name: "Repo Prueba", passwordHash: "$argon2id$falso" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Object.keys(result.value).sort()).toEqual(["email", "id", "name"]);
  });

  it("el mismo correo otra vez → EMAIL_DUPLICADO (P2002 traducido)", async () => {
    const result = await insertUser({ email, name: "Otro", passwordHash: "$argon2id$falso" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("EMAIL_DUPLICADO");
  });

  it("dos altas simultáneas con el mismo correo: exactamente una gana", async () => {
    const racer = `carrera-${randomUUID()}@example.com`;
    const results = await Promise.all(
      Array.from({ length: 5 }, () => insertUser({ email: racer, name: "Carrera", passwordHash: "x" })),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.error.code === "EMAIL_DUPLICADO")).toHaveLength(4);
    await db.user.deleteMany({ where: { email: racer } });
  });

  it("la BD rechaza un correo en mayúsculas aunque alguien se salte zod (CHECK)", async () => {
    await expect(
      insertUser({ email: `MAYUS-${randomUUID()}@example.com`, name: "Mayus", passwordHash: "x" }),
    ).rejects.toThrow(/users_email_lowercase_check/);
  });
});
