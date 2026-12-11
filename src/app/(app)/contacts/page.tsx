import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonClasses } from "@/components/ui/button";
import { ContactList, ContactSearchForm, type ContactListQuery } from "@/features/contacts/components/contact-list";
import { NEW_CONTACT_PATH } from "@/features/contacts/paths";
import { getContactsPage } from "@/features/contacts/queries";

export const metadata: Metadata = { title: "Contactos · Gestor de contactos" };

function textParam(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

/** Lee la URL y consulta: depende de la petición, así que va dentro de <Suspense> (Cache Components). */
async function ContactsResults({ searchParams }: Pick<PageProps<"/contacts">, "searchParams">) {
  const params = await searchParams;
  const query: ContactListQuery = { q: textParam(params.q), type: textParam(params.type) };
  const result = await getContactsPage(params);

  return (
    <>
      <ContactSearchForm query={query} />
      {result.ok ? (
        <ContactList page={result.value} query={query} />
      ) : (
        <p role="alert" className="text-red-700 dark:text-red-400">
          {result.error.message}
        </p>
      )}
    </>
  );
}

export default function ContactsPage(props: PageProps<"/contacts">) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Contactos</h1>
        <Link href={NEW_CONTACT_PATH} className={buttonClasses("primary")}>
          Nuevo contacto
        </Link>
      </div>
      <Suspense fallback={<p className="text-zinc-500">Cargando contactos…</p>}>
        <ContactsResults searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
