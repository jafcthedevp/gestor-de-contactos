import { createInterface } from "node:readline";
import { Prisma } from "@/generated/prisma/client";
import type { Err } from "@/lib/result";

/** Utilidades de los scripts de consola (no se usan en la app). */

const ENTER = new Set(["\r", "\n"]);
const CTRL_C = "\u0003";
const BACKSPACE = new Set(["\u007f", "\b"]);

export function writeOut(message: string): void {
  process.stdout.write(`${message}\n`);
}

export function writeErr(message: string): void {
  process.stderr.write(`${message}\n`);
}

/**
 * Describe un error inesperado SIN datos personales: de un error de consulta de Prisma solo se
 * muestra el código, porque su mensaje puede incluir los valores de la fila (correo, DNI…).
 */
export function describeError(error: unknown): string {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return `Error de base de datos (${error.code}).`;
  }
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  return "Error desconocido.";
}

/**
 * Ejecuta el `main` de un script: su valor es el código de salida. Un error inesperado se muestra
 * sin datos personales y sale con 1. `cleanup` (cerrar la BD) corre siempre.
 */
export async function runScript(main: () => Promise<number>, cleanup: () => Promise<void>): Promise<void> {
  try {
    process.exitCode = await main();
  } catch (error) {
    writeErr(describeError(error));
    process.exitCode = 1;
  } finally {
    await cleanup();
  }
}

/** Muestra un error esperado (`Result`) con el detalle por campo. */
export function writeResultError(error: Err<string>["error"], fieldLabels: Readonly<Record<string, string>> = {}): void {
  writeErr(error.message);
  for (const [field, messages] of Object.entries(error.fieldErrors ?? {})) {
    writeErr(`  - ${fieldLabels[field] ?? field}: ${(messages ?? []).join("; ")}`);
  }
}

/**
 * Pide un valor sin mostrarlo en pantalla. Si la entrada no es una terminal (p. ej. se envía por
 * tubería), lee la primera línea de stdin; así la contraseña no queda en el historial del shell.
 */
export async function promptHidden(question: string): Promise<string> {
  const { stdin, stdout } = process;

  if (!stdin.isTTY) {
    const lines = createInterface({ input: stdin });
    for await (const line of lines) {
      lines.close();
      return line;
    }
    throw new Error("No se recibió ningún valor por la entrada estándar.");
  }

  stdout.write(question);
  stdin.setRawMode(true);
  stdin.setEncoding("utf8");
  stdin.resume();

  return new Promise<string>((resolve, reject) => {
    let value = "";

    const finish = (): void => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    };

    function onData(chunk: string): void {
      for (const char of chunk) {
        if (ENTER.has(char)) {
          finish();
          resolve(value);
          return;
        }
        if (char === CTRL_C) {
          finish();
          reject(new Error("Cancelado por el usuario."));
          return;
        }
        value = BACKSPACE.has(char) ? value.slice(0, -1) : value + char;
      }
    }

    stdin.on("data", onData);
  });
}
