import type { Metadata } from "next";
import { Suspense } from "react";
import { EmailForm } from "@/features/account/components/email-form";
import { PhonesForm } from "@/features/account/components/phones-form";
import { savedPhonesToFormValues } from "@/features/account/form-data";
import { getMyAccount } from "@/features/account/queries";

export const metadata: Metadata = { title: "Mi cuenta · Gestor de contactos" };

/** Lo que depende de la sesión se transmite aparte; los títulos salen al instante. */
async function AccountSections() {
  const account = await getMyAccount();

  return (
    <>
      <section aria-labelledby="account-data" className="flex flex-col gap-3">
        <h2 id="account-data" className="text-lg font-semibold">
          Tus datos
        </h2>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
          <dt className="text-zinc-600 dark:text-zinc-400">Nombre</dt>
          <dd>{account.name}</dd>
          <dt className="text-zinc-600 dark:text-zinc-400">Correo</dt>
          <dd>{account.email}</dd>
        </dl>
      </section>

      <section aria-labelledby="account-email" className="flex flex-col gap-3">
        <h2 id="account-email" className="text-lg font-semibold">
          Cambiar correo
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Es el correo con el que inicias sesión. Para cambiarlo escribe tu contraseña; al guardarlo se cierran tus
          sesiones en otros dispositivos.
        </p>
        <EmailForm />
      </section>

      <section aria-labelledby="account-phones" className="flex flex-col gap-3">
        <h2 id="account-phones" className="text-lg font-semibold">
          Móviles
        </h2>
        <PhonesForm savedValues={savedPhonesToFormValues(account.phones)} hasSavedPhones={account.phones.length > 0} />
      </section>
    </>
  );
}

/** R16: "Mi cuenta". La barrera es `getMyAccount()` (requireUser), no el layout ni el proxy. */
export default function AccountPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Mi cuenta</h1>
      <Suspense fallback={<p className="text-zinc-500">Cargando…</p>}>
        <AccountSections />
      </Suspense>
    </>
  );
}
