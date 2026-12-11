import { randomInt, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { isUniqueViolationOf } from "@/server/prisma-errors";

// R16 contra Postgres real: lo que garantiza la BD aunque alguien se salte el servidor.
// El mínimo de un móvil es regla del servidor (paso siguiente); aquí solo el máximo y la unicidad.

const NUMBER_INDEX = "user_phones_number_key";
const POSITION_INDEX = "user_phones_userId_position_key";

const createdUserIds: string[] = [];

async function newUser(): Promise<string> {
  const user = await db.user.create({
    data: { email: `phones-${randomUUID()}@example.com`, name: "Móviles Prueba", passwordHash: "x" },
    select: { id: true },
  });
  createdUserIds.push(user.id);
  return user.id;
}

/** Móvil peruano válido (R5) y distinto en cada llamada, para no chocar entre ejecuciones. */
function newMobile(): string {
  return `+519${String(randomInt(0, 100_000_000)).padStart(8, "0")}`;
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Se esperaba que la BD rechazara la operación");
}

let userA: string;
let userB: string;

beforeAll(async () => {
  userA = await newUser();
  userB = await newUser();
});

afterAll(async () => {
  // onDelete: Cascade borra también sus móviles.
  await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await db.$disconnect();
});

describe("user_phones contra Postgres (R16)", () => {
  it("un usuario puede tener 2 móviles: principal (0) y respaldo (1)", async () => {
    await db.userPhone.createMany({
      data: [
        { userId: userA, number: newMobile(), position: 0 },
        { userId: userA, number: newMobile(), position: 1 },
      ],
    });
    const phones = await db.userPhone.findMany({ where: { userId: userA }, orderBy: { position: "asc" } });
    expect(phones.map((p) => p.position)).toEqual([0, 1]);
  });

  it("un tercer móvil (position 2) lo rechaza el CHECK: máximo 2", async () => {
    await expect(
      db.userPhone.create({ data: { userId: userA, number: newMobile(), position: 2 } }),
    ).rejects.toThrow(/user_phones_position_check/);
  });

  it("una posición negativa también la rechaza el CHECK", async () => {
    await expect(
      db.userPhone.create({ data: { userId: userB, number: newMobile(), position: -1 } }),
    ).rejects.toThrow(/user_phones_position_check/);
  });

  it("la misma posición dos veces en un usuario → índice (userId, position)", async () => {
    const userId = await newUser();
    await db.userPhone.create({ data: { userId, number: newMobile(), position: 0 } });
    const error = await rejection(db.userPhone.create({ data: { userId, number: newMobile(), position: 0 } }));
    expect(isUniqueViolationOf(error, POSITION_INDEX)).toBe(true);
    expect(isUniqueViolationOf(error, NUMBER_INDEX)).toBe(false);
  });

  it("el móvil de otro usuario → índice de number (se traducirá a TELEFONO_DUPLICADO)", async () => {
    const number = newMobile();
    await db.userPhone.create({ data: { userId: userB, number, position: 0 } });
    const other = await newUser();
    const error = await rejection(db.userPhone.create({ data: { userId: other, number, position: 0 } }));
    expect(isUniqueViolationOf(error, NUMBER_INDEX)).toBe(true);
    expect(isUniqueViolationOf(error, POSITION_INDEX)).toBe(false);
  });

  it("el mismo número dos veces en la propia cuenta también choca con el índice de number", async () => {
    const userId = await newUser();
    const number = newMobile();
    await db.userPhone.create({ data: { userId, number, position: 0 } });
    const error = await rejection(db.userPhone.create({ data: { userId, number, position: 1 } }));
    expect(isUniqueViolationOf(error, NUMBER_INDEX)).toBe(true);
  });

  it("dos usuarios guardando el mismo móvil a la vez: exactamente uno gana", async () => {
    const number = newMobile();
    const racers = await Promise.all(Array.from({ length: 5 }, () => newUser()));
    const results = await Promise.allSettled(
      racers.map((userId) => db.userPhone.create({ data: { userId, number, position: 0 } })),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r) => r.status === "rejected");
    expect(rejected).toHaveLength(4);
    for (const r of rejected) expect(isUniqueViolationOf(r.reason, NUMBER_INDEX)).toBe(true);
  });

  it("reemplazar dentro de una transacción (borrar y volver a crear) libera la posición y el número", async () => {
    const userId = await newUser();
    const [principal, respaldo] = [newMobile(), newMobile()];
    await db.userPhone.createMany({
      data: [
        { userId, number: principal, position: 0 },
        { userId, number: respaldo, position: 1 },
      ],
    });
    // Se elimina el principal: el respaldo pasa a la posición 0.
    await db.$transaction([
      db.userPhone.deleteMany({ where: { userId } }),
      db.userPhone.create({ data: { userId, number: respaldo, position: 0 } }),
    ]);
    const phones = await db.userPhone.findMany({ where: { userId }, select: { number: true, position: true } });
    expect(phones).toEqual([{ number: respaldo, position: 0 }]);
  });

  it("al borrar el usuario se borran sus móviles (onDelete: Cascade)", async () => {
    const userId = await newUser();
    const number = newMobile();
    await db.userPhone.create({ data: { userId, number, position: 0 } });
    await db.user.delete({ where: { id: userId } });
    expect(await db.userPhone.count({ where: { number } })).toBe(0);
  });
});
