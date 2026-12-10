/**
 * Resultado de una operación que puede fallar por una razón **esperada** (de negocio).
 * Los errores inesperados (BD caída, bugs) no se modelan aquí: se lanzan.
 * Ver docs/architecture.md §3.
 */
export type FieldErrors = Readonly<Partial<Record<string, readonly string[]>>>;

export type Ok<T> = { readonly ok: true; readonly value: T };

export type Err<E extends string> = {
  readonly ok: false;
  readonly error: {
    readonly code: E;
    readonly message: string;
    readonly fieldErrors?: FieldErrors;
  };
};

export type Result<T, E extends string> = Ok<T> | Err<E>;

export function ok<T>(value: T): Ok<T> {
  return { ok: true, value };
}

export function err<E extends string>(code: E, message: string, fieldErrors?: FieldErrors): Err<E> {
  return fieldErrors === undefined
    ? { ok: false, error: { code, message } }
    : { ok: false, error: { code, message, fieldErrors } };
}
