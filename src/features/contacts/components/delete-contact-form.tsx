"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import type { DeleteContactState } from "../actions";

type DeleteContactAction = (state: DeleteContactState) => Promise<DeleteContactState>;

const INITIAL_STATE: DeleteContactState = {};

/**
 * Eliminar pide confirmación con `<details>`: funciona sin JavaScript (a diferencia de `confirm()`)
 * y no se elimina con un solo clic accidental. La eliminación es lógica (R11).
 */
export function DeleteContactForm({ action, contactName }: { readonly action: DeleteContactAction; readonly contactName: string }) {
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);

  return (
    <details className="rounded-md border border-red-200 p-4 dark:border-red-900">
      <summary className="cursor-pointer text-sm font-medium text-red-800 dark:text-red-300">Eliminar contacto</summary>
      <form action={formAction} className="mt-3 flex flex-col gap-3">
        <FormAlert message={state.message} />
        <p className="text-sm text-zinc-700 dark:text-zinc-300">
          {contactName} dejará de aparecer en el listado y en las búsquedas, y su DNI quedará libre para otro
          contacto. El historial se conserva.
        </p>
        <Button type="submit" variant="danger" disabled={pending} className="self-start">
          {pending ? "Eliminando…" : "Sí, eliminar"}
        </Button>
      </form>
    </details>
  );
}
