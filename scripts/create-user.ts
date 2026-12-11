/**
 * Alta de usuarios (spec §2 y §6: no hay registro público).
 *
 *   npm run user:create -- --email ana@empresa.pe --name "Ana Pérez"
 *
 * La contraseña se pide por teclado sin mostrarla (dos veces). También se puede enviar por la
 * entrada estándar, nunca como argumento: los argumentos quedan en el historial del shell.
 */
import { parseArgs } from "node:util";
import { createUser } from "@/features/users/service";
import { db } from "@/server/db";
import { promptHidden, runScript, writeErr, writeOut, writeResultError } from "./lib/cli";

const USAGE = [
  'Uso: npm run user:create -- --email <correo> --name "<nombre>"',
  "La contraseña se pide por teclado (no se muestra) o se lee de la entrada estándar.",
].join("\n");

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      email: { type: "string" },
      name: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
    strict: true,
  });

  if (values.help === true) {
    writeOut(USAGE);
    return 0;
  }
  if (values.email === undefined || values.name === undefined) {
    writeErr(USAGE);
    return 1;
  }

  const password = await promptHidden("Contraseña: ");
  if (process.stdin.isTTY) {
    const confirmation = await promptHidden("Repite la contraseña: ");
    if (confirmation !== password) {
      writeErr("Las contraseñas no coinciden. No se creó el usuario.");
      return 1;
    }
  }

  const result = await createUser({ email: values.email, name: values.name, password });
  if (!result.ok) {
    writeResultError(result.error, { email: "--email", name: "--name", password: "contraseña" });
    return 1;
  }

  writeOut(`Usuario creado (id ${result.value.id}).`);
  return 0;
}

void runScript(main, () => db.$disconnect());
