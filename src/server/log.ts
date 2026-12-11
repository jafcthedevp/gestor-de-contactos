import "server-only";

/**
 * Registro de errores inesperados que NO deben interrumpir al usuario (docs/architecture.md §3).
 * Una línea JSON en stderr, que recoge el log del servidor. `console` está prohibido por ESLint
 * para que no se registren objetos enteros con datos personales: aquí solo entran un nombre de
 * evento y campos de texto que el llamador elige (ids, códigos de error), nunca DNI, teléfono,
 * correo ni nombres.
 */
export function logError(event: string, details: Readonly<Record<string, string>>): void {
  process.stderr.write(`${JSON.stringify({ level: "error", at: new Date().toISOString(), event, ...details })}\n`);
}

/** Código de un error de Node (`EACCES`, `ENOSPC`…) o su nombre; nunca el mensaje completo. */
export function errorCodeOf(error: unknown): string {
  if (error instanceof Error && "code" in error && typeof error.code === "string") return error.code;
  return error instanceof Error ? error.name : "unknown";
}
