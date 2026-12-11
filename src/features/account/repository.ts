import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { err, ok, type FieldErrors, type Result } from "@/lib/result";
import { db } from "@/server/db";
import { isUniqueViolationOf } from "@/server/prisma-errors";
import type { AccountDTO } from "./dto";
import { MOBILE_REQUIRED_MESSAGE, keepsRequiredMobile } from "./schema";

/** Índices únicos de la BD que garantizan R16 también ante dos cambios simultáneos. */
const USER_EMAIL_INDEX = "users_email_key";
const USER_PHONE_NUMBER_INDEX = "user_phones_number_key";

export const EMAIL_DUPLICADO_MESSAGE = "Otro usuario ya tiene este correo";
export const TELEFONO_DUPLICADO_MESSAGE = "Otro usuario ya tiene este móvil";

type Tx = Prisma.TransactionClient;

export async function findAccount(userId: string): Promise<AccountDTO | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { email: true, name: true, phones: { select: { number: true }, orderBy: { position: "asc" } } },
  });
  return user === null ? null : { email: user.email, name: user.name, phones: user.phones.map((p) => p.number) };
}

export type PasswordCheck = {
  readonly email: string;
  readonly passwordHash: string;
};

/** Solo lo necesario para verificar la contraseña actual (R16) y armar la clave del límite (§7). */
export async function findPasswordCheck(userId: string): Promise<PasswordCheck | null> {
  return db.user.findUnique({ where: { id: userId }, select: { email: true, passwordHash: true } });
}

/**
 * R16 / spec §6: cambia el correo y, en la MISMA transacción, cierra las demás sesiones del usuario
 * (la actual sigue abierta). Un correo de otro usuario lo detecta el índice único, no un SELECT previo.
 */
export async function updateEmailClosingOtherSessions(
  userId: string,
  email: string,
  currentSessionId: string,
): Promise<Result<void, "EMAIL_DUPLICADO">> {
  try {
    await db.$transaction([
      db.user.update({ where: { id: userId }, data: { email }, select: { id: true } }),
      db.session.deleteMany({ where: { userId, id: { not: currentSessionId } } }),
    ]);
    return ok(undefined);
  } catch (error) {
    if (isUniqueViolationOf(error, USER_EMAIL_INDEX)) {
      return err("EMAIL_DUPLICADO", EMAIL_DUPLICADO_MESSAGE, { email: [EMAIL_DUPLICADO_MESSAGE] });
    }
    throw error;
  }
}

/**
 * Bloquea la fila del usuario hasta que termine la transacción (`FOR UPDATE`): dos cambios de
 * móviles simultáneos del mismo usuario se ejecutan uno tras otro, así el conteo del mínimo (R16)
 * es el real y no chocan por la posición. `$queryRaw` con plantilla: el id va como parámetro.
 */
async function lockUser(tx: Tx, userId: string): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE`;
  // Lo llama una acción que ya pasó requireUser(): que no exista es un error inesperado, no de negocio.
  if (rows.length !== 1) throw new Error("user_not_found");
}

/**
 * TELEFONO_DUPLICADO: qué filas del formulario chocaron, para marcarlas. Se consulta después de
 * que la BD rechazó el cambio (la transacción ya se deshizo: los móviles propios no cuentan).
 */
async function phonesTakenByOthers(userId: string, numbers: readonly string[]): Promise<FieldErrors> {
  const taken = await db.userPhone.findMany({
    where: { number: { in: [...numbers] }, userId: { not: userId } },
    select: { number: true },
  });
  const takenSet = new Set(taken.map((row) => row.number));
  const errors: Record<string, string[]> = {};
  numbers.forEach((number, index) => {
    if (takenSet.has(number)) errors[`phones.${index}.number`] = [TELEFONO_DUPLICADO_MESSAGE];
  });
  return errors;
}

/**
 * R16: deja exactamente estos móviles, en este orden (0 = principal). Se rechaza si dejaría sin
 * móviles a quien ya tenía alguno, o si un número es de otro usuario (índice único de la BD).
 */
export async function replaceUserPhones(
  userId: string,
  numbers: readonly string[],
): Promise<Result<void, "MOVIL_REQUERIDO" | "TELEFONO_DUPLICADO">> {
  try {
    return await db.$transaction(async (tx): Promise<Result<void, "MOVIL_REQUERIDO">> => {
      await lockUser(tx, userId);
      const currentCount = await tx.userPhone.count({ where: { userId } });
      if (!keepsRequiredMobile(currentCount, numbers.length)) {
        return err("MOVIL_REQUERIDO", MOBILE_REQUIRED_MESSAGE, { phones: [MOBILE_REQUIRED_MESSAGE] });
      }
      await tx.userPhone.deleteMany({ where: { userId } });
      await tx.userPhone.createMany({ data: numbers.map((number, position) => ({ userId, number, position })) });
      return ok(undefined);
    });
  } catch (error) {
    if (isUniqueViolationOf(error, USER_PHONE_NUMBER_INDEX)) {
      return err("TELEFONO_DUPLICADO", TELEFONO_DUPLICADO_MESSAGE, await phonesTakenByOthers(userId, numbers));
    }
    throw error;
  }
}
