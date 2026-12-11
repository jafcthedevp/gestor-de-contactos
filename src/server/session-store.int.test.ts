import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MS_PER_DAY, type SessionPolicy } from "@/lib/session-policy";
import { hashSessionToken } from "@/lib/session-token";
import { db } from "./db";
import { deleteSessionByToken, insertSession, validateSessionToken } from "./session-store";

// Pruebas contra Postgres real (job `integration` del CI). Cada ejecución usa su propio usuario.
const POLICY: SessionPolicy = { ttlMs: 30 * MS_PER_DAY, renewThresholdMs: 15 * MS_PER_DAY };
const NOW = new Date("2026-12-10T12:00:00.000Z");
const inDays = (days: number): Date => new Date(NOW.getTime() + days * MS_PER_DAY);

let userId: string;

beforeAll(async () => {
  const user = await db.user.create({
    data: { email: `sesion-${randomUUID()}@example.com`, name: "Prueba Sesión", passwordHash: "x" },
  });
  userId = user.id;
});

afterAll(async () => {
  await db.user.delete({ where: { id: userId } }); // las sesiones caen en cascada
  await db.$disconnect();
});

async function storedSessions(): Promise<{ tokenHash: string; expiresAt: Date }[]> {
  return db.session.findMany({ where: { userId }, select: { tokenHash: true, expiresAt: true } });
}

describe("session-store (spec §6) contra Postgres", () => {
  it("guarda solo el hash del token y vence en 30 días", async () => {
    const { token, expiresAt } = await insertSession(userId, NOW, POLICY);
    const rows = await storedSessions();
    const row = rows.find((r) => r.tokenHash === hashSessionToken(token));

    expect(row?.expiresAt).toEqual(inDays(30));
    expect(expiresAt).toEqual(inDays(30));
    expect(rows.some((r) => r.tokenHash === token)).toBe(false);
    await deleteSessionByToken(token);
  });

  it("valida el token y devuelve solo id, correo y nombre del usuario", async () => {
    const { token } = await insertSession(userId, NOW, POLICY);
    const session = await validateSessionToken(token, NOW, POLICY);
    expect(session?.user.id).toBe(userId);
    expect(Object.keys(session?.user ?? {}).sort()).toEqual(["email", "id", "name"]);
    // R16: el id de la fila, para cerrar las DEMÁS sesiones al cambiar el correo.
    const row = await db.session.findUnique({ where: { tokenHash: hashSessionToken(token) }, select: { id: true } });
    expect(session?.sessionId).toBe(row?.id);
    await deleteSessionByToken(token);
  });

  it("un token desconocido no es válido", async () => {
    await expect(validateSessionToken("x".repeat(43), NOW, POLICY)).resolves.toBeNull();
  });

  it("con menos de 15 días restantes se renueva en la BD por otros 30", async () => {
    const { token } = await insertSession(userId, NOW, POLICY);
    const later = inDays(20); // quedan 10 días
    const session = await validateSessionToken(token, later, POLICY);
    const expected = new Date(later.getTime() + 30 * MS_PER_DAY);

    expect(session?.expiresAt).toEqual(expected);
    const row = (await storedSessions()).find((r) => r.tokenHash === hashSessionToken(token));
    expect(row?.expiresAt).toEqual(expected);
    await deleteSessionByToken(token);
  });

  it("con 15 días o más restantes no escribe en la BD", async () => {
    const { token } = await insertSession(userId, NOW, POLICY);
    await validateSessionToken(token, inDays(10), POLICY); // quedan 20
    const row = (await storedSessions()).find((r) => r.tokenHash === hashSessionToken(token));
    expect(row?.expiresAt).toEqual(inDays(30));
    await deleteSessionByToken(token);
  });

  it("vencida → no es válida y se borra de la BD", async () => {
    const { token } = await insertSession(userId, NOW, POLICY);
    await expect(validateSessionToken(token, inDays(30), POLICY)).resolves.toBeNull();
    expect((await storedSessions()).some((r) => r.tokenHash === hashSessionToken(token))).toBe(false);
  });

  it("logout: tras borrarla, el mismo token deja de servir", async () => {
    const { token } = await insertSession(userId, NOW, POLICY);
    await deleteSessionByToken(token);
    await expect(validateSessionToken(token, NOW, POLICY)).resolves.toBeNull();
  });

  it("crear una sesión limpia las vencidas del mismo usuario", async () => {
    const old = await insertSession(userId, inDays(-40), POLICY); // venció hace 10 días
    const fresh = await insertSession(userId, NOW, POLICY);
    const hashes = (await storedSessions()).map((r) => r.tokenHash);
    expect(hashes).not.toContain(hashSessionToken(old.token));
    expect(hashes).toContain(hashSessionToken(fresh.token));
    await deleteSessionByToken(fresh.token);
  });

  it("borrar el usuario borra sus sesiones (ON DELETE CASCADE)", async () => {
    const other = await db.user.create({
      data: { email: `cascada-${randomUUID()}@example.com`, name: "Cascada", passwordHash: "x" },
    });
    const { token } = await insertSession(other.id, NOW, POLICY);
    await db.user.delete({ where: { id: other.id } });
    await expect(validateSessionToken(token, NOW, POLICY)).resolves.toBeNull();
  });
});
