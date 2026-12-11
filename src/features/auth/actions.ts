"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { clientIpFromForwardedFor } from "@/lib/client-ip";
import type { FieldErrors } from "@/lib/result";
import { LOGIN_PATH, endSession, startSession } from "@/server/session";
import { authenticate } from "./service";

/** Estado del formulario de login entre envíos (useActionState). */
export type LoginFormState = {
  readonly message?: string;
  readonly fieldErrors?: FieldErrors;
  /** Se devuelve para no obligar a reescribir el correo. La contraseña nunca se devuelve. */
  readonly email?: string;
};

const HOME_PATH = "/";

/**
 * Login. Es la única acción sin `requireUser()`: es la que crea la sesión.
 * Next verifica el `Origin` de las Server Actions (CSRF) y la cookie es SameSite=Lax.
 */
export async function loginAction(_previous: LoginFormState, formData: FormData): Promise<LoginFormState> {
  const email = formData.get("email");
  const ip = clientIpFromForwardedFor((await headers()).get("x-forwarded-for"));

  const result = await authenticate({ email, password: formData.get("password") }, ip);
  if (!result.ok) {
    return {
      message: result.error.message,
      ...(result.error.fieldErrors === undefined ? {} : { fieldErrors: result.error.fieldErrors }),
      email: typeof email === "string" ? email : "",
    };
  }

  await startSession(result.value.userId);
  redirect(HOME_PATH);
}

/** Logout: borra la sesión de la BD y la cookie. Sin sesión no hay nada que cerrar: no falla. */
export async function logoutAction(): Promise<void> {
  await endSession();
  redirect(LOGIN_PATH);
}
