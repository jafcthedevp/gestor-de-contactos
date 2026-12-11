"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FieldErrors } from "@/lib/result";
import { TOO_MANY_WRITES_MESSAGE, consumeWriteQuota } from "@/server/rate-limit";
import { requireUser } from "@/server/session";
import {
  contactFormDataToInput,
  contactFormValues,
  hasPhotoFile,
  photoFormDataToInput,
  type ContactFormValues,
} from "./form-data";
import { CONTACTS_PATH, contactPath } from "./paths";
import { createContact, editContact, removeContact } from "./service";

/**
 * Server Actions de contactos. Orden fijo (docs/architecture.md §1):
 * 1. requireUser() → 2. límite de escrituras (spec §7) → 3. servicio (zod + reglas + BD).
 * Next verifica el `Origin` (CSRF) y la cookie es SameSite=Lax.
 */

/** Estado del formulario entre envíos (useActionState). */
export type ContactFormState = {
  /** Cambia en cada envío fallido para que el formulario se vuelva a montar con `values`. */
  readonly submission: number;
  readonly message?: string;
  readonly fieldErrors?: FieldErrors;
  readonly values?: ContactFormValues;
  /** Se envió una foto pero el guardado falló: el navegador no la conserva, hay que elegirla otra vez. */
  readonly photoDiscarded?: boolean;
};

function failedSubmission(
  previous: ContactFormState,
  formData: FormData,
  message: string,
  fieldErrors?: FieldErrors,
): ContactFormState {
  return {
    submission: previous.submission + 1,
    message,
    ...(fieldErrors === undefined ? {} : { fieldErrors }),
    values: contactFormValues(formData),
    photoDiscarded: hasPhotoFile(formData),
  };
}

export async function createContactAction(previous: ContactFormState, formData: FormData): Promise<ContactFormState> {
  const user = await requireUser();
  if (!consumeWriteQuota(user.id)) return failedSubmission(previous, formData, TOO_MANY_WRITES_MESSAGE);

  const result = await createContact(contactFormDataToInput(formData), photoFormDataToInput(formData), user.id);
  if (!result.ok) return failedSubmission(previous, formData, result.error.message, result.error.fieldErrors);

  revalidatePath(CONTACTS_PATH);
  redirect(contactPath(result.value.id));
}

/** `contactId` llega desde el cliente (`bind`): el servicio lo valida como UUID. */
export async function updateContactAction(
  contactId: string,
  previous: ContactFormState,
  formData: FormData,
): Promise<ContactFormState> {
  const user = await requireUser();
  if (!consumeWriteQuota(user.id)) return failedSubmission(previous, formData, TOO_MANY_WRITES_MESSAGE);

  const result = await editContact(
    contactId,
    contactFormDataToInput(formData),
    photoFormDataToInput(formData),
    user.id,
  );
  if (!result.ok) return failedSubmission(previous, formData, result.error.message, result.error.fieldErrors);

  revalidatePath(CONTACTS_PATH);
  redirect(contactPath(result.value.id));
}

export type DeleteContactState = { readonly message?: string };

/** Con `bind(null, id)` queda como acción de useActionState; no necesita el estado anterior. */
export async function deleteContactAction(contactId: string): Promise<DeleteContactState> {
  const user = await requireUser();
  if (!consumeWriteQuota(user.id)) return { message: TOO_MANY_WRITES_MESSAGE };

  const result = await removeContact(contactId, user.id);
  if (!result.ok) return { message: result.error.message };

  revalidatePath(CONTACTS_PATH);
  redirect(CONTACTS_PATH);
}
