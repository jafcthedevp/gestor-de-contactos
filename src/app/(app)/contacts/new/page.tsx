import type { Metadata } from "next";
import { Suspense } from "react";
import { createContactAction } from "@/features/contacts/actions";
import { ContactForm } from "@/features/contacts/components/contact-form";
import { EMPTY_CONTACT_FORM } from "@/features/contacts/form-data";
import { CONTACTS_PATH } from "@/features/contacts/paths";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Nuevo contacto · Gestor de contactos" };

/** El formulario solo se entrega con una sesión válida en la BD. */
async function NewContactForm() {
  await requireUser();
  return (
    <ContactForm
      action={createContactAction}
      initialValues={EMPTY_CONTACT_FORM}
      currentPhotoUrl={null}
      submitLabel="Crear contacto"
      cancelHref={CONTACTS_PATH}
    />
  );
}

export default function NewContactPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Nuevo contacto</h1>
      <Suspense fallback={<p className="text-zinc-500">Cargando…</p>}>
        <NewContactForm />
      </Suspense>
    </>
  );
}
