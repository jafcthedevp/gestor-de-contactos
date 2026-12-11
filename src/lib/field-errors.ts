import type { z } from "zod";
import type { FieldErrors } from "./result";

/** Clave para errores que no pertenecen a un campo concreto. */
export const FORM_ERROR_KEY = "_form";

/**
 * Errores de zod indexados por la ruta del campo unida con puntos (`phones.1.number`, `emails.0`).
 * A diferencia de `z.flattenError`, conserva la posición dentro de listas, que el formulario
 * necesita para marcar la fila exacta.
 */
export function fieldErrorsFromZod(error: z.ZodError): FieldErrors {
  const errors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length === 0 ? FORM_ERROR_KEY : issue.path.map(String).join(".");
    (errors[key] ??= []).push(issue.message);
  }
  return errors;
}
