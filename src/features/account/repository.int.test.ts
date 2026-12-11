import { randomInt, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { hashSessionToken } from "@/lib/session-token";
import { db } from "@/server/db";
import {
  EMAIL_DUPLICADO_MESSAGE,
  TELEFONO_DUPLICADO_MESSAGE,
  findAccount,
  replaceUserPhones,
  updateEmailClosingOtherSessions,
} from "./repository";
import { MOBILE_REQUIRED_MESSAGE } from "./schema";

// R16 contra Postgres real: transacciones, índices únicos y el mínimo de un móvil con la fila bloqueada.

const createdUserIds: string[] = [];
const FAR_FUTURE = new Date(Date.UTC(2100, 0, 1));

async function newUser(): Promise<{ id: string; email: string }> {
  const user = await db.user.create({
    data: { email: `cuenta-${randomUUID()}@example.com`, name: "Cuenta Prueba", passwordHash: "x" },
    select: { id: true, email: true },
  });
  createdUserIds.push(user.id);
  return user;
}

async function newSession(userId: string): Promise<string> {
  const session = await db.session.create({
    data: { userId, tokenHash: hashSessionToken(randomUUID()), expiresAt: FAR_FUTURE },
    select: { id: true },
  });
  return session.id;
}

/** Móvil peruano válido (R5) y distinto en cada llamada. */
function newMobile(): string {
  return `+519${String(randomInt(0, 100_000_000)).padStart(8, "0")}`;
}

async function phonesOf(userId: string): Promise<readonly string[]> {
  return (await findAccount(userId))?.phones ?? [];
}

afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await db.$disconnect();
});

describe("account repository contra Postgres (R16)", () => {
  describe("updateEmailClosingOtherSessions", () => {
    it("cambia el correo y cierra las demás sesiones; la actual sigue abierta", async () => {
      const user = await newUser();
      const current = await newSession(user.id);
      await newSession(user.id);
      await newSession(user.id);
      const otherUser = await newUser();
      const otherUserSession = await newSession(otherUser.id);

      const email = `nuevo-${randomUUID()}@example.com`;
      expect(await updateEmailClosingOtherSessions(user.id, email, current)).toEqual({ ok: true, value: undefined });

      expect((await findAccount(user.id))?.email).toBe(email);
      const sessions = await db.session.findMany({ where: { userId: user.id }, select: { id: true } });
      expect(sessions).toEqual([{ id: current }]);
      // Las sesiones de otros usuarios no se tocan.
      expect(await db.session.count({ where: { id: otherUserSession } })).toBe(1);
    });

    it("el correo de otro usuario → EMAIL_DUPLICADO, y no cierra ninguna sesión", async () => {
      const user = await newUser();
      const current = await newSession(user.id);
      const other = await newSession(user.id);
      const taken = await newUser();

      const result = await updateEmailClosingOtherSessions(user.id, taken.email, current);
      expect(result).toEqual({
        ok: false,
        error: { code: "EMAIL_DUPLICADO", message: EMAIL_DUPLICADO_MESSAGE, fieldErrors: { email: [EMAIL_DUPLICADO_MESSAGE] } },
      });
      expect((await findAccount(user.id))?.email).toBe(user.email);
      expect(await db.session.count({ where: { id: { in: [current, other] } } })).toBe(2);
    });

    it("dos usuarios pidiendo el mismo correo a la vez: exactamente uno lo consigue", async () => {
      const email = `carrera-${randomUUID()}@example.com`;
      const racers = await Promise.all(Array.from({ length: 4 }, () => newUser()));
      const results = await Promise.all(
        racers.map(async (user) => updateEmailClosingOtherSessions(user.id, email, await newSession(user.id))),
      );
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.filter((r) => !r.ok && r.error.code === "EMAIL_DUPLICADO")).toHaveLength(3);
    });
  });

  describe("replaceUserPhones", () => {
    it("un usuario sin móviles puede guardar 1 o 2, en orden (el primero es el principal)", async () => {
      const user = await newUser();
      const [principal, respaldo] = [newMobile(), newMobile()];
      expect((await replaceUserPhones(user.id, [principal, respaldo])).ok).toBe(true);
      expect(await phonesOf(user.id)).toEqual([principal, respaldo]);
    });

    it("un usuario sin móviles puede seguir sin móviles", async () => {
      const user = await newUser();
      expect((await replaceUserPhones(user.id, [])).ok).toBe(true);
      expect(await phonesOf(user.id)).toEqual([]);
    });

    it("con móviles guardados no puede quedarse sin ninguno → MOVIL_REQUERIDO, sin cambios", async () => {
      const user = await newUser();
      const mobile = newMobile();
      await replaceUserPhones(user.id, [mobile]);

      const result = await replaceUserPhones(user.id, []);
      expect(result).toEqual({
        ok: false,
        error: { code: "MOVIL_REQUERIDO", message: MOBILE_REQUIRED_MESSAGE, fieldErrors: { phones: [MOBILE_REQUIRED_MESSAGE] } },
      });
      expect(await phonesOf(user.id)).toEqual([mobile]);
    });

    it("puede eliminar cualquiera mientras le quede otro: al quitar el principal, el respaldo pasa a principal", async () => {
      const user = await newUser();
      const [principal, respaldo] = [newMobile(), newMobile()];
      await replaceUserPhones(user.id, [principal, respaldo]);

      expect((await replaceUserPhones(user.id, [respaldo])).ok).toBe(true);
      expect(await phonesOf(user.id)).toEqual([respaldo]);
    });

    it("puede reemplazar un móvil, e intercambiar principal y respaldo", async () => {
      const user = await newUser();
      const [a, b, c] = [newMobile(), newMobile(), newMobile()];
      await replaceUserPhones(user.id, [a, b]);

      expect((await replaceUserPhones(user.id, [b, a])).ok).toBe(true);
      expect(await phonesOf(user.id)).toEqual([b, a]);
      expect((await replaceUserPhones(user.id, [b, c])).ok).toBe(true);
      expect(await phonesOf(user.id)).toEqual([b, c]);
    });

    it("el móvil de otro usuario → TELEFONO_DUPLICADO marcando la fila, sin cambios", async () => {
      const owner = await newUser();
      const taken = newMobile();
      await replaceUserPhones(owner.id, [taken]);
      const user = await newUser();
      const mine = newMobile();
      await replaceUserPhones(user.id, [mine]);

      const result = await replaceUserPhones(user.id, [mine, taken]);
      expect(result).toEqual({
        ok: false,
        error: {
          code: "TELEFONO_DUPLICADO",
          message: TELEFONO_DUPLICADO_MESSAGE,
          fieldErrors: { "phones.1.number": [TELEFONO_DUPLICADO_MESSAGE] },
        },
      });
      expect(await phonesOf(user.id)).toEqual([mine]);
    });

    it("conservar sus propios móviles no choca consigo mismo", async () => {
      const user = await newUser();
      const mobile = newMobile();
      await replaceUserPhones(user.id, [mobile]);
      expect((await replaceUserPhones(user.id, [mobile])).ok).toBe(true);
    });

    it("dos usuarios guardando el mismo móvil a la vez: exactamente uno lo consigue", async () => {
      const mobile = newMobile();
      const racers = await Promise.all(Array.from({ length: 4 }, () => newUser()));
      const results = await Promise.all(racers.map((user) => replaceUserPhones(user.id, [mobile])));
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.filter((r) => !r.ok && r.error.code === "TELEFONO_DUPLICADO")).toHaveLength(3);
    });

    it("cambios simultáneos del mismo usuario se ejecutan uno tras otro (sin chocar por la posición)", async () => {
      const user = await newUser();
      await replaceUserPhones(user.id, [newMobile()]);
      const attempts = Array.from({ length: 4 }, () => [newMobile(), newMobile()]);
      const results = await Promise.all(attempts.map((numbers) => replaceUserPhones(user.id, numbers)));
      expect(results.every((r) => r.ok)).toBe(true);
      // Quedan exactamente los móviles de uno de los intentos, completos.
      expect(attempts).toContainEqual(await phonesOf(user.id));
    });

    it("quitar el último y agregar otro a la vez: nunca queda sin móviles", async () => {
      const user = await newUser();
      await replaceUserPhones(user.id, [newMobile()]);
      const [emptied, replaced] = await Promise.all([
        replaceUserPhones(user.id, []),
        replaceUserPhones(user.id, [newMobile()]),
      ]);
      expect(emptied.ok).toBe(false);
      expect(replaced.ok).toBe(true);
      expect(await phonesOf(user.id)).toHaveLength(1);
    });
  });
});
