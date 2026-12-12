"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonClasses } from "@/components/ui/button";
import { FieldErrorText, FormAlert } from "@/components/ui/form-alert";
import { TextField } from "@/components/ui/text-field";
import { MOBILE_PREFIXES, MOBILE_PREFIX_LABELS } from "@/lib/peru-phone";
import { PHOTO_ACCEPT_ATTRIBUTE, PHOTO_HELP_TEXT, PHOTO_MAX_BYTES, PHOTO_TOO_LARGE_MESSAGE } from "@/lib/photo";
import type { FieldErrors } from "@/lib/result";
import type { ContactFormState } from "../actions";
import { CONTACT_FIELD, type ContactFormValues } from "../form-data";
import {
  CONTACT_TYPES,
  CONTACT_TYPE_LABELS,
  MAX_EMAILS,
  MAX_MOBILE_PHONES,
  PHOTO_EMPTY_MESSAGE,
  REMOVE_PHOTO_VALUE,
} from "../schema";

type ContactFormAction = (state: ContactFormState, formData: FormData) => Promise<ContactFormState>;

type ContactFormProps = {
  readonly action: ContactFormAction;
  readonly initialValues: ContactFormValues;
  /** Foto guardada (al editar), para mostrarla y ofrecer quitarla (R10). */
  readonly currentPhotoUrl: string | null;
  readonly submitLabel: string;
  readonly cancelHref: string;
};

const INITIAL_STATE: ContactFormState = { submission: 0 };

/** Marca un control con error que no admite `aria-invalid` (radio) para poder darle el foco. */
const FIRST_ERROR_FOCUS_ATTRIBUTE = "data-invalid";

/**
 * Formulario de alta y edición. Es un `<form>` con Server Action: sin JavaScript también envía
 * (una fila de móvil y una de correo); con JavaScript se pueden agregar y quitar filas.
 * Toda la validación la hace el servidor con `contactSchema`.
 */
export function ContactForm({ action, initialValues, currentPhotoUrl, submitLabel, cancelHref }: ContactFormProps) {
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);

  return (
    <form action={formAction} noValidate className="flex flex-col gap-6">
      <FormAlert message={state.message} />
      {/* Tras cada envío fallido se vuelve a montar con lo enviado y sus errores. */}
      <ContactFields
        key={state.submission}
        values={state.values ?? initialValues}
        errors={state.fieldErrors ?? {}}
        focusFirstError={state.submission > 0}
        currentPhotoUrl={currentPhotoUrl}
        photoDiscarded={state.photoDiscarded ?? false}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : submitLabel}
        </Button>
        <Link href={cancelHref} className={buttonClasses("secondary")}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}

type Row<T> = T & { readonly key: number; readonly errors: readonly string[] | undefined };

function ContactFields({
  values,
  errors,
  focusFirstError,
  currentPhotoUrl,
  photoDiscarded,
}: {
  readonly values: ContactFormValues;
  readonly errors: FieldErrors;
  readonly focusFirstError: boolean;
  readonly currentPhotoUrl: string | null;
  readonly photoDiscarded: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const nextKey = useRef(values.phones.length + values.emails.length);
  // Cada fila guarda sus errores al montarse: si luego se quita una fila, no se desalinean.
  const [phones, setPhones] = useState<ReadonlyArray<Row<{ prefix: string; number: string }>>>(() =>
    values.phones.map((phone, index) => ({
      ...phone,
      key: index,
      errors: [...(errors[`phones.${index}.prefix`] ?? []), ...(errors[`phones.${index}.number`] ?? [])],
    })),
  );
  const [emails, setEmails] = useState<ReadonlyArray<Row<{ email: string }>>>(() =>
    values.emails.map((email, index) => ({ email, key: values.phones.length + index, errors: errors[`emails.${index}`] })),
  );

  // docs/architecture.md §4: foco al primer campo con error.
  useEffect(() => {
    if (!focusFirstError) return;
    containerRef.current
      ?.querySelector<HTMLElement>(`[aria-invalid='true'], [${FIRST_ERROR_FOCUS_ATTRIBUTE}='true']`)
      ?.focus();
  }, [focusFirstError]);

  const takeKey = (): number => {
    nextKey.current += 1;
    return nextKey.current;
  };

  return (
    <div ref={containerRef} className="flex flex-col gap-6">
      <TypeField value={values.type} errors={errors.type} />

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Nombres"
          name={CONTACT_FIELD.firstNames}
          defaultValue={values.firstNames}
          autoComplete="off"
          required
          errors={errors.firstNames}
        />
        <TextField
          label="Apellidos"
          name={CONTACT_FIELD.lastNames}
          defaultValue={values.lastNames}
          autoComplete="off"
          required
          errors={errors.lastNames}
        />
      </div>

      <TextField
        label="DNI"
        name={CONTACT_FIELD.dni}
        defaultValue={values.dni}
        inputMode="numeric"
        autoComplete="off"
        required
        className="sm:max-w-48"
        errors={errors.dni}
      />

      <RowsFieldset
        legend={`Móviles (1 a ${MAX_MOBILE_PHONES})`}
        errors={errors.phones}
        canAdd={phones.length < MAX_MOBILE_PHONES}
        addLabel="Agregar móvil"
        onAdd={() => setPhones((rows) => [...rows, { key: takeKey(), prefix: MOBILE_PREFIXES[0], number: "", errors: undefined }])}
      >
        {phones.map((row, index) => (
          <PhoneRow
            key={row.key}
            row={row}
            position={index + 1}
            onRemove={phones.length > 1 ? () => setPhones((rows) => rows.filter((r) => r.key !== row.key)) : undefined}
          />
        ))}
      </RowsFieldset>

      <RowsFieldset
        legend={`Correos (1 a ${MAX_EMAILS})`}
        errors={errors.emails}
        canAdd={emails.length < MAX_EMAILS}
        addLabel="Agregar correo"
        onAdd={() => setEmails((rows) => [...rows, { key: takeKey(), email: "", errors: undefined }])}
      >
        {emails.map((row, index) => (
          <EmailRow
            key={row.key}
            row={row}
            position={index + 1}
            onRemove={emails.length > 1 ? () => setEmails((rows) => rows.filter((r) => r.key !== row.key)) : undefined}
          />
        ))}
      </RowsFieldset>

      <TextField
        label="Teléfono fijo (opcional)"
        name={CONTACT_FIELD.landlinePhone}
        defaultValue={values.landlinePhone}
        inputMode="tel"
        autoComplete="off"
        placeholder="01 1234567"
        className="sm:max-w-48"
        errors={errors.landlinePhone}
      />

      <PhotoField
        currentPhotoUrl={currentPhotoUrl}
        removeChecked={values.removePhoto}
        errors={[...(errors.photo ?? []), ...(errors.removePhoto ?? [])]}
        discarded={photoDiscarded}
      />
    </div>
  );
}

/**
 * R9/R10: foto opcional. El navegador solo ayuda (tipos en `accept`, aviso de peso antes de enviar,
 * vista previa); el servidor revisa todo de nuevo. Un `<input type="file">` no se puede rellenar
 * después de un error: por eso se avisa que hay que volver a elegir la foto.
 *
 * Elegir una foto y marcar «Quitar» se excluyen: elegir una desmarca la casilla y marcar la casilla
 * descarta la foto elegida. Así el flujo es "elegir la foto y guardar". Sin JavaScript el servidor
 * rechaza las dos a la vez (`photoChangeSchema`).
 */
function PhotoField({
  currentPhotoUrl,
  removeChecked,
  errors,
  discarded,
}: {
  readonly currentPhotoUrl: string | null;
  readonly removeChecked: boolean;
  readonly errors: readonly string[];
  readonly discarded: boolean;
}) {
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  /** Lo que se ve sin enviar: archivo vacío o demasiado grande. Se descarta antes de enviar. */
  const [clientError, setClientError] = useState<string | null>(null);
  const [remove, setRemove] = useState(removeChecked);

  // Libera la URL temporal de la vista previa al cambiarla o al desmontar.
  useEffect(() => {
    if (preview === null) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    // Un archivo vacío (el servidor lo tomaría como "sin foto") o demasiado grande (lo rechazaría)
    // se descarta antes de enviar, con su aviso.
    const error = clientPhotoError(file);
    if (error !== null) event.currentTarget.value = "";
    setClientError(error);
    const accepted = file !== undefined && error === null;
    setPreview(accepted ? URL.createObjectURL(file) : null);
    if (accepted) setRemove(false);
  }

  function onRemoveChange(event: ChangeEvent<HTMLInputElement>) {
    const checked = event.currentTarget.checked;
    setRemove(checked);
    if (!checked) return;
    if (fileInput.current !== null) fileInput.current.value = "";
    setPreview(null);
    setClientError(null);
  }

  const shownErrors = clientError === null ? errors : [clientError, ...errors];
  const hasErrors = shownErrors.length > 0;
  // Lo que quedará al guardar: la foto elegida, la actual, o ninguna (se verá la inicial).
  const shownPhoto = remove ? null : (preview ?? currentPhotoUrl);

  return (
    <fieldset className="flex flex-col gap-3 rounded-md border border-zinc-200 p-4 dark:border-zinc-800">
      <legend className="px-1 text-sm font-medium">Foto (opcional)</legend>
      <div className="flex flex-wrap items-center gap-4">
        {shownPhoto === null ? null : <Avatar name="" photoUrl={shownPhoto} size="lg" />}
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-file`} className="text-sm">
            {currentPhotoUrl === null ? "Subir una foto" : "Reemplazar la foto"}
          </label>
          <input
            ref={fileInput}
            id={`${id}-file`}
            name={CONTACT_FIELD.photo}
            type="file"
            accept={PHOTO_ACCEPT_ATTRIBUTE}
            onChange={onChange}
            aria-invalid={hasErrors}
            aria-describedby={`${id}-help${hasErrors ? ` ${id}-error` : ""}`}
            className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-zinc-200 dark:file:bg-zinc-800 dark:hover:file:bg-zinc-700"
          />
          <p id={`${id}-help`} className="text-xs text-zinc-500">
            {PHOTO_HELP_TEXT} Se guarda recortada en cuadrado y sin datos de ubicación.
          </p>
        </div>
      </div>
      {currentPhotoUrl === null ? null : (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name={CONTACT_FIELD.removePhoto}
            value={REMOVE_PHOTO_VALUE}
            checked={remove}
            onChange={onRemoveChange}
            className="size-4 accent-zinc-900 dark:accent-zinc-100"
          />
          Quitar la foto (se mostrará la inicial)
        </label>
      )}
      {discarded && !hasErrors ? (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          Vuelve a elegir la foto: el navegador no la conserva después de un error.
        </p>
      ) : null}
      <FieldErrorText id={`${id}-error`} errors={hasErrors ? shownErrors : undefined} />
    </fieldset>
  );
}

/** R9: lo que el navegador puede avisar sin enviar. El servidor lo revisa todo de nuevo. */
function clientPhotoError(file: File | undefined): string | null {
  if (file === undefined) return null;
  if (file.size === 0) return PHOTO_EMPTY_MESSAGE;
  if (file.size > PHOTO_MAX_BYTES) return PHOTO_TOO_LARGE_MESSAGE;
  return null;
}

/** R13: dos opciones → botones de radio (se ven ambas sin abrir nada). */
function TypeField({ value, errors }: { readonly value: string; readonly errors: readonly string[] | undefined }) {
  const errorId = useId();
  const hasErrors = errors !== undefined && errors.length > 0;
  return (
    <fieldset aria-describedby={hasErrors ? errorId : undefined} className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">Tipo</legend>
      <div className="flex gap-6">
        {CONTACT_TYPES.map((type, index) => (
          <label key={type} className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name={CONTACT_FIELD.type}
              value={type}
              defaultChecked={value === type}
              // aria-invalid no aplica a un radio: el error se anuncia por el fieldset.
              {...(hasErrors && index === 0 ? { [FIRST_ERROR_FOCUS_ATTRIBUTE]: "true" } : {})}
              required
              className="size-4 accent-zinc-900 dark:accent-zinc-100"
            />
            {CONTACT_TYPE_LABELS[type]}
          </label>
        ))}
      </div>
      <FieldErrorText id={errorId} errors={errors} />
    </fieldset>
  );
}

function RowsFieldset({
  legend,
  errors,
  canAdd,
  addLabel,
  onAdd,
  children,
}: {
  readonly legend: string;
  readonly errors: readonly string[] | undefined;
  readonly canAdd: boolean;
  readonly addLabel: string;
  readonly onAdd: () => void;
  readonly children: ReactNode;
}) {
  const errorId = useId();
  return (
    <fieldset
      aria-describedby={errors === undefined ? undefined : errorId}
      className="flex flex-col gap-3 rounded-md border border-zinc-200 p-4 dark:border-zinc-800"
    >
      <legend className="px-1 text-sm font-medium">{legend}</legend>
      {children}
      <FieldErrorText id={errorId} errors={errors} />
      {canAdd ? (
        <Button variant="secondary" onClick={onAdd} className="self-start">
          {addLabel}
        </Button>
      ) : null}
    </fieldset>
  );
}

const INPUT_CLASSES =
  "h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-500 focus:ring-2 focus:ring-zinc-300 aria-[invalid=true]:border-red-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100";

function RemoveButton({ label, onRemove }: { readonly label: string; readonly onRemove: (() => void) | undefined }) {
  if (onRemove === undefined) return null;
  return (
    <Button variant="secondary" onClick={onRemove} aria-label={label}>
      Quitar
    </Button>
  );
}

function PhoneRow({
  row,
  position,
  onRemove,
}: {
  readonly row: Row<{ prefix: string; number: string }>;
  readonly position: number;
  readonly onRemove: (() => void) | undefined;
}) {
  const id = useId();
  const hasErrors = row.errors !== undefined && row.errors.length > 0;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-end gap-2">
        <label htmlFor={`${id}-prefix`} className="sr-only">
          Prefijo del móvil {position}
        </label>
        <select
          id={`${id}-prefix`}
          name={CONTACT_FIELD.phonePrefix}
          defaultValue={row.prefix}
          className={INPUT_CLASSES}
        >
          {MOBILE_PREFIXES.map((prefix) => (
            <option key={prefix} value={prefix}>
              {MOBILE_PREFIX_LABELS[prefix]}
            </option>
          ))}
        </select>
        <label htmlFor={`${id}-number`} className="sr-only">
          Número del móvil {position}
        </label>
        <input
          id={`${id}-number`}
          name={CONTACT_FIELD.phoneNumber}
          defaultValue={row.number}
          inputMode="tel"
          autoComplete="off"
          placeholder="987 654 321"
          aria-invalid={hasErrors}
          aria-describedby={hasErrors ? `${id}-error` : undefined}
          className={`${INPUT_CLASSES} w-44`}
        />
        <RemoveButton label={`Quitar el móvil ${position}`} onRemove={onRemove} />
      </div>
      <FieldErrorText id={`${id}-error`} errors={row.errors} />
    </div>
  );
}

function EmailRow({
  row,
  position,
  onRemove,
}: {
  readonly row: Row<{ email: string }>;
  readonly position: number;
  readonly onRemove: (() => void) | undefined;
}) {
  const id = useId();
  const hasErrors = row.errors !== undefined && row.errors.length > 0;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-end gap-2">
        <label htmlFor={`${id}-email`} className="sr-only">
          Correo {position}
        </label>
        <input
          id={`${id}-email`}
          name={CONTACT_FIELD.email}
          type="email"
          defaultValue={row.email}
          autoComplete="off"
          placeholder="nombre@empresa.pe"
          aria-invalid={hasErrors}
          aria-describedby={hasErrors ? `${id}-error` : undefined}
          className={`${INPUT_CLASSES} w-full max-w-sm`}
        />
        <RemoveButton label={`Quitar el correo ${position}`} onRemove={onRemove} />
      </div>
      <FieldErrorText id={`${id}-error`} errors={row.errors} />
    </div>
  );
}
