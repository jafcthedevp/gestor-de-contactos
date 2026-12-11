/** Lo que muestra "Mi cuenta" (R16). Nunca incluye passwordHash. */
export type AccountDTO = {
  readonly email: string;
  readonly name: string;
  /** E.164, en orden: el primero es el principal. De 0 a 2. */
  readonly phones: readonly string[];
};
