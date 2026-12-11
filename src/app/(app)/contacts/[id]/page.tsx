import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { buttonClasses } from "@/components/ui/button";
import { deleteContactAction } from "@/features/contacts/actions";
import { ContactTypeBadge } from "@/features/contacts/components/contact-list";
import { DeleteContactForm } from "@/features/contacts/components/delete-contact-form";
import { CONTACTS_PATH, editContactPath } from "@/features/contacts/paths";
import { getContact } from "@/features/contacts/queries";
import { formatDateTime } from "@/lib/format";
import { formatMobileForDisplay, landlineForDisplay } from "@/lib/peru-phone";

export const metadata: Metadata = { title: "Contacto · Gestor de contactos" };

function DetailRow({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr]">
      <dt className="text-sm font-medium text-zinc-600 dark:text-zinc-400">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

async function ContactDetail({ params }: Pick<PageProps<"/contacts/[id]">, "params">) {
  const { id } = await params;
  const contact = await getContact(id);
  if (contact === null) notFound();

  const fullName = `${contact.firstNames} ${contact.lastNames}`;
  return (
    <article className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={contact.firstNames} photoUrl={contact.photoUrl} size="lg" />
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">{fullName}</h1>
          <ContactTypeBadge type={contact.type} />
        </div>
        <Link href={editContactPath(contact.id)} className={buttonClasses("secondary", "ml-auto")}>
          Editar
        </Link>
      </div>

      <dl className="divide-y divide-zinc-200 dark:divide-zinc-800">
        <DetailRow label="DNI">{contact.dni}</DetailRow>
        <DetailRow label={contact.mobilePhones.length === 1 ? "Móvil" : "Móviles"}>
          <ul>
            {contact.mobilePhones.map((phone) => (
              <li key={phone}>
                <a href={`tel:${phone}`} className="underline-offset-2 hover:underline">
                  {formatMobileForDisplay(phone)}
                </a>
              </li>
            ))}
          </ul>
        </DetailRow>
        <DetailRow label={contact.emails.length === 1 ? "Correo" : "Correos"}>
          <ul>
            {contact.emails.map((email) => (
              <li key={email}>
                <a href={`mailto:${email}`} className="break-all underline-offset-2 hover:underline">
                  {email}
                </a>
              </li>
            ))}
          </ul>
        </DetailRow>
        <DetailRow label="Teléfono fijo">
          {contact.landlinePhone === null ? (
            <span className="text-zinc-500">—</span>
          ) : (
            <a href={`tel:${contact.landlinePhone}`} className="underline-offset-2 hover:underline">
              {landlineForDisplay(contact.landlinePhone)}
            </a>
          )}
        </DetailRow>
        <DetailRow label="Creado">
          {formatDateTime(contact.createdAt)} por {contact.createdByName}
        </DetailRow>
        <DetailRow label="Última modificación">
          {formatDateTime(contact.updatedAt)} por {contact.updatedByName}
        </DetailRow>
      </dl>

      <DeleteContactForm action={deleteContactAction.bind(null, contact.id)} contactName={fullName} />
    </article>
  );
}

export default function ContactPage(props: PageProps<"/contacts/[id]">) {
  return (
    <>
      <Link href={CONTACTS_PATH} className="self-start text-sm text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-400">
        ← Volver a contactos
      </Link>
      <Suspense fallback={<p className="text-zinc-500">Cargando…</p>}>
        <ContactDetail params={props.params} />
      </Suspense>
    </>
  );
}
