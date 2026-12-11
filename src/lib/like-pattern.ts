/**
 * Escapa los comodines de `LIKE` de Postgres (`%`, `_`) y el carácter de escape (`\`).
 * Prisma NO los escapa en `contains` (verificado con una prueba de integración): sin esto,
 * buscar `_` encontraría todos los contactos.
 */
export function escapeLikePattern(text: string): string {
  return text.replace(/[\\%_]/g, "\\$&");
}
