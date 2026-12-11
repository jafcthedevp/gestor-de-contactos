"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FormAlert, FormNotice } from "@/components/ui/form-alert";
import { TextField } from "@/components/ui/text-field";
import { changeEmailAction, type EmailFormState } from "../actions";
import { ACCOUNT_FIELD } from "../form-data";
import { useFocusFirstError } from "./use-focus-first-error";

const INITIAL_STATE: EmailFormState = { submission: 0 };

/**
 * R16: cambiar el correo exige la contraseña actual y cierra las demás sesiones. Es un `<form>` con
 * Server Action: funciona sin JavaScript. Toda la validación la hace el servidor.
 */
export function EmailForm() {
  const [state, formAction, pending] = useActionState(changeEmailAction, INITIAL_STATE);
  const errors = state.fieldErrors ?? {};
  const containerRef = useFocusFirstError(state.submission, state.fieldErrors !== undefined);

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <FormAlert message={state.message} />
      <FormNotice message={state.success} />
      {/* Se vuelve a montar en cada envío: tras guardar queda vacío; tras un error, con lo escrito. */}
      <div key={state.submission} ref={containerRef} className="flex flex-col gap-4 sm:max-w-sm">
        <TextField
          label="Correo nuevo"
          name={ACCOUNT_FIELD.email}
          type="email"
          autoComplete="email"
          required
          defaultValue={state.values?.email ?? ""}
          errors={errors.email}
        />
        <TextField
          label="Contraseña actual"
          name={ACCOUNT_FIELD.currentPassword}
          type="password"
          autoComplete="current-password"
          required
          errors={errors.currentPassword}
        />
      </div>
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? "Guardando…" : "Cambiar correo"}
      </Button>
    </form>
  );
}
