import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { updateContactAction } from "@/features/contacts/actions";
import { ContactForm } from "@/features/contacts/components/contact-form";
import { contactDetailToFormValues } from "@/features/contacts/form-data";
import { contactPath } from "@/features/contacts/paths";
import { getContact } from "@/features/contacts/queries";

export const metadata: Metadata = { title: "Editar contacto · Gestor de contactos" };

async function EditContactForm({ params }: Pick<PageProps<"/contacts/[id]/edit">, "params">) {
  const { id } = await params;
  const contact = await getContact(id);
  if (contact === null) notFound();

  return (
    <ContactForm
      action={updateContactAction.bind(null, contact.id)}
      initialValues={contactDetailToFormValues(contact)}
      currentPhotoUrl={contact.photoUrl}
      submitLabel="Guardar cambios"
      cancelHref={contactPath(contact.id)}
    />
  );
}

export default function EditContactPage(props: PageProps<"/contacts/[id]/edit">) {
  return (
    <>
      <h1 className="text-2xl font-semibold">Editar contacto</h1>
      <Suspense fallback={<p className="text-zinc-500">Cargando…</p>}>
        <EditContactForm params={props.params} />
      </Suspense>
    </>
  );
}
