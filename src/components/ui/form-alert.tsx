/** Mensaje general de un formulario (error de negocio o límite). `role="alert"` lo anuncia al aparecer. */
export function FormAlert({ message }: { readonly message: string | undefined }) {
  if (message === undefined) return null;
  return (
    <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
      {message}
    </p>
  );
}

/** Confirmación de que se guardó. `role="status"` lo anuncia sin interrumpir (no es un error). */
export function FormNotice({ message }: { readonly message: string | undefined }) {
  if (message === undefined) return null;
  return (
    <p role="status" className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800 dark:bg-green-950 dark:text-green-200">
      {message}
    </p>
  );
}

/** Errores de un campo, enlazados al control con `aria-describedby={id}`. */
export function FieldErrorText({ id, errors }: { readonly id: string; readonly errors: readonly string[] | undefined }) {
  if (errors === undefined || errors.length === 0) return null;
  return (
    <p id={id} className="text-sm text-red-700 dark:text-red-400">
      {errors.join(" ")}
    </p>
  );
}
