"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { clientIpFromForwardedFor } from "@/lib/client-ip";
import type { FieldErrors } from "@/lib/result";
import { TOO_MANY_WRITES_MESSAGE, consumeWriteQuota } from "@/server/rate-limit";
import { requireSession, requireUser } from "@/server/session";
import {
  emailFormDataToInput,
  emailFormValues,
  phonesFormDataToInput,
  phonesFormValues,
  toFormRowErrors,
  type PhonesFormValues,
} from "./form-data";
import { changeEmail, changePhones } from "./service";

/**
 * Server Actions de "Mi cuenta" (R16). Orden fijo (docs/architecture.md §1):
 * 1. sesión → 2. límite de escrituras (spec §7) → 3. servicio (zod + reglas + BD).
 * Next verifica el `Origin` (CSRF) y la cookie es SameSite=Lax.
 */

/** Estado de un formulario de "Mi cuenta" entre envíos (useActionState). */
export type AccountFormState<Values> = {
  /** Cambia en cada envío para que el formulario se vuelva a montar (con `values` o con lo guardado). */
  readonly submission: number;
  readonly message?: string;
  readonly success?: string;
  readonly fieldErrors?: FieldErrors;
  /** Solo tras un error: lo que el usuario envió. */
  readonly values?: Values;
};

export type EmailFormState = AccountFormState<{ readonly email: string }>;
export type PhonesFormState = AccountFormState<PhonesFormValues>;

// Sin `export`: un archivo "use server" solo puede exportar funciones async (y tipos).
const EMAIL_CHANGED_MESSAGE = "Correo actualizado. Se cerraron tus otras sesiones abiertas.";
const PHONES_CHANGED_MESSAGE = "Móviles actualizados.";

/** R16: cambiar el correo con la contraseña actual; cierra las demás sesiones (no esta). */
export async function changeEmailAction(previous: EmailFormState, formData: FormData): Promise<EmailFormState> {
  const { user, sessionId } = await requireSession();
  const submission = previous.submission + 1;
  const values = emailFormValues(formData);
  if (!consumeWriteQuota(user.id)) return { submission, message: TOO_MANY_WRITES_MESSAGE, values };

  // Spec §6/§7: el límite de contraseñas es por correo + IP, el mismo que el login.
  const ip = clientIpFromForwardedFor((await headers()).get("x-forwarded-for"));
  const result = await changeEmail(emailFormDataToInput(formData), user.id, sessionId, ip);
  if (!result.ok) {
    return {
      submission,
      message: result.error.message,
      ...(result.error.fieldErrors === undefined ? {} : { fieldErrors: result.error.fieldErrors }),
      values,
    };
  }

  // Vuelve a pedir la página para mostrar el correo nuevo.
  refresh();
  return { submission, success: EMAIL_CHANGED_MESSAGE };
}

/** R16: dejar 0 a 2 móviles (con el mínimo de uno desde que guardó el primero). Sin contraseña. */
export async function changePhonesAction(previous: PhonesFormState, formData: FormData): Promise<PhonesFormState> {
  const user = await requireUser();
  const submission = previous.submission + 1;
  const values = phonesFormValues(formData);
  if (!consumeWriteQuota(user.id)) return { submission, message: TOO_MANY_WRITES_MESSAGE, values };

  const { input, formRows } = phonesFormDataToInput(formData);
  const result = await changePhones(input, user.id);
  if (!result.ok) {
    return {
      submission,
      message: result.error.message,
      ...(result.error.fieldErrors === undefined ? {} : { fieldErrors: toFormRowErrors(result.error.fieldErrors, formRows) }),
      values,
    };
  }

  refresh();
  return { submission, success: PHONES_CHANGED_MESSAGE };
}
