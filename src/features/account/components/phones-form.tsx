"use client";

import { useActionState, useId } from "react";
import { Button } from "@/components/ui/button";
import { FieldErrorText, FormAlert, FormNotice } from "@/components/ui/form-alert";
import { MOBILE_PREFIXES, MOBILE_PREFIX_LABELS } from "@/lib/peru-phone";
import { changePhonesAction, type PhonesFormState } from "../actions";
import { ACCOUNT_FIELD, type PhonesFormValues } from "../form-data";
import { USER_MAX_MOBILE_PHONES } from "../schema";
import { useFocusFirstError } from "./use-focus-first-error";

const INITIAL_STATE: PhonesFormState = { submission: 0 };

/** R16: una fila fija por móvil permitido; la primera es la principal. */
const ROWS = Array.from({ length: USER_MAX_MOBILE_PHONES }, (_, index) => index);
const rowLabel = (index: number): string => (index === 0 ? "Móvil principal" : "Móvil de respaldo");

const INPUT_CLASSES =
  "h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-500 focus:ring-2 focus:ring-zinc-300 aria-[invalid=true]:border-red-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100";

/**
 * R16: de 0 a 2 móviles en filas fijas (principal y respaldo); un número vacío es "sin móvil".
 * Desde que guardó el primero, el servidor no deja quedarse sin ninguno. Sin JavaScript también
 * funciona: no hay filas que agregar ni quitar.
 */
export function PhonesForm({
  savedValues,
  hasSavedPhones,
}: {
  /** Lo guardado; se vuelve a leer después de cada cambio exitoso. */
  readonly savedValues: PhonesFormValues;
  readonly hasSavedPhones: boolean;
}) {
  const [state, formAction, pending] = useActionState(changePhonesAction, INITIAL_STATE);
  const errors = state.fieldErrors ?? {};
  const containerRef = useFocusFirstError(state.submission, state.fieldErrors !== undefined);
  const listErrorId = useId();
  const values = state.values ?? savedValues;

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <FormAlert message={state.message} />
      <FormNotice message={state.success} />
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {hasSavedPhones
          ? "Para quitar un móvil, borra su número. Siempre debe quedarte al menos uno."
          : "Puedes registrar hasta dos móviles."}
      </p>
      <div
        key={state.submission}
        ref={containerRef}
        aria-describedby={errors.phones === undefined ? undefined : listErrorId}
        className="flex flex-col gap-4"
      >
        {ROWS.map((index) => (
          <PhoneRow
            key={index}
            label={rowLabel(index)}
            value={values.phones[index] ?? { prefix: MOBILE_PREFIXES[0], number: "" }}
            errors={[...(errors[`phones.${index}.prefix`] ?? []), ...(errors[`phones.${index}.number`] ?? [])]}
          />
        ))}
        <FieldErrorText id={listErrorId} errors={errors.phones} />
      </div>
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? "Guardando…" : "Guardar móviles"}
      </Button>
    </form>
  );
}

function PhoneRow({
  label,
  value,
  errors,
}: {
  readonly label: string;
  readonly value: { readonly prefix: string; readonly number: string };
  readonly errors: readonly string[];
}) {
  const id = useId();
  const hasErrors = errors.length > 0;
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap items-end gap-2">
        <label htmlFor={`${id}-prefix`} className="sr-only">
          Prefijo del {label.toLowerCase()}
        </label>
        <select id={`${id}-prefix`} name={ACCOUNT_FIELD.phonePrefix} defaultValue={value.prefix} className={INPUT_CLASSES}>
          {MOBILE_PREFIXES.map((prefix) => (
            <option key={prefix} value={prefix}>
              {MOBILE_PREFIX_LABELS[prefix]}
            </option>
          ))}
        </select>
        <label htmlFor={`${id}-number`} className="sr-only">
          Número del {label.toLowerCase()}
        </label>
        <input
          id={`${id}-number`}
          name={ACCOUNT_FIELD.phoneNumber}
          defaultValue={value.number}
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="987 654 321"
          aria-invalid={hasErrors}
          aria-describedby={hasErrors ? `${id}-error` : undefined}
          className={`${INPUT_CLASSES} w-44`}
        />
      </div>
      <FieldErrorText id={`${id}-error`} errors={hasErrors ? errors : undefined} />
    </fieldset>
  );
}
