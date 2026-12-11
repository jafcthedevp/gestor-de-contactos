import "server-only";
import { requireUser } from "@/server/session";
import type { AccountDTO } from "./dto";
import { getAccount } from "./service";

/** Lectura para "Mi cuenta" (R16). Verifica la sesión aunque la página ya lo haga. Solo la propia cuenta. */
export async function getMyAccount(): Promise<AccountDTO> {
  const user = await requireUser();
  const account = await getAccount(user.id);
  // requireUser() acaba de encontrar al usuario: que no exista es un error inesperado.
  if (account === null) throw new Error("user_not_found");
  return account;
}
