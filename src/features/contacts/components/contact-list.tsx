import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { buttonClasses } from "@/components/ui/button";
import { SEARCH_QUERY_MAX_LENGTH } from "@/lib/contact-search";
import { formatMobileForDisplay } from "@/lib/peru-phone";
import type { ContactListItemDTO, ContactListPageDTO } from "../dto";
import { CONTACTS_PATH, NEW_CONTACT_PATH, contactPath } from "../paths";
import { CONTACT_TYPES, CONTACT_TYPE_LABELS, type ContactType } from "../schema";

/** Lo que el usuario escribió en la URL, tal cual, para volver a mostrarlo en el buscador. */
export type ContactListQuery = { readonly q: string; readonly type: string };

/** Buscador: un `<form method="get">`, funciona sin JavaScript y la búsqueda queda en la URL. */
export function ContactSearchForm({ query }: { readonly query: ContactListQuery }) {
  const hasFilters = query.q !== "" || query.type !== "";
  return (
    <form role="search" action={CONTACTS_PATH} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="flex flex-1 flex-col gap-1">
        <label htmlFor="contact-search" className="text-sm font-medium">
          Buscar
        </label>
        <input
          id="contact-search"
          name="q"
          type="search"
          defaultValue={query.q}
          maxLength={SEARCH_QUERY_MAX_LENGTH}
          placeholder="Nombre, DNI, teléfono o correo"
          className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-500 focus:ring-2 focus:ring-zinc-300 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="contact-type" className="text-sm font-medium">
          Tipo
        </label>
        <select
          id="contact-type"
          name="type"
          defaultValue={query.type}
          className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          <option value="">Todos</option>
          {CONTACT_TYPES.map((type) => (
            <option key={type} value={type}>
              {CONTACT_TYPE_LABELS[type]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex gap-2">
        <button type="submit" className={buttonClasses("primary")}>
          Buscar
        </button>
        {hasFilters ? (
          <Link href={CONTACTS_PATH} className={buttonClasses("secondary")}>
            Limpiar
          </Link>
        ) : null}
      </div>
    </form>
  );
}

export function ContactTypeBadge({ type }: { readonly type: ContactType }) {
  const colors =
    type === "CLIENTE"
      ? "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200"
      : "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${colors}`}>{CONTACT_TYPE_LABELS[type]}</span>;
}

function ContactListItem({ contact }: { readonly contact: ContactListItemDTO }) {
  const fullName = `${contact.firstNames} ${contact.lastNames}`;
  return (
    <li>
      <Link
        href={contactPath(contact.id)}
        className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1 rounded-md px-3 py-3 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-zinc-500 md:grid-cols-[auto_2fr_1fr_1fr_2fr] dark:hover:bg-zinc-900"
      >
        <Avatar name={contact.firstNames} photoUrl={contact.photoUrl} />
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{fullName}</span>
          <ContactTypeBadge type={contact.type} />
        </span>
        <span className="col-start-2 text-sm text-zinc-600 md:col-start-auto dark:text-zinc-400">
          <span className="sr-only">DNI </span>
          {contact.maskedDni}
        </span>
        <span className="col-start-2 text-sm text-zinc-600 md:col-start-auto dark:text-zinc-400">
          {formatMobileForDisplay(contact.mainMobilePhone)}
        </span>
        <span className="col-start-2 truncate text-sm text-zinc-600 md:col-start-auto dark:text-zinc-400">
          {contact.mainEmail}
        </span>
      </Link>
    </li>
  );
}

function pageHref(query: ContactListQuery, page: number): string {
  const params = new URLSearchParams();
  if (query.q !== "") params.set("q", query.q);
  if (query.type !== "") params.set("type", query.type);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search === "" ? CONTACTS_PATH : `${CONTACTS_PATH}?${search}`;
}

function Pagination({ page, query }: { readonly page: ContactListPageDTO; readonly query: ContactListQuery }) {
  if (page.pageCount <= 1 && page.page === 1) return null;
  const linkClasses = buttonClasses("secondary");
  return (
    <nav aria-label="Paginación" className="flex items-center justify-between gap-4">
      {page.page > 1 ? (
        <Link href={pageHref(query, Math.min(page.page - 1, page.pageCount))} className={linkClasses}>
          Anterior
        </Link>
      ) : (
        <span />
      )}
      <span className="text-sm text-zinc-600 dark:text-zinc-400" aria-current="page">
        Página {page.page} de {page.pageCount}
      </span>
      {page.page < page.pageCount ? (
        <Link href={pageHref(query, page.page + 1)} className={linkClasses}>
          Siguiente
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

export function ContactList({ page, query }: { readonly page: ContactListPageDTO; readonly query: ContactListQuery }) {
  const filtered = query.q !== "" || query.type !== "";

  if (page.total === 0) {
    return (
      <div className="flex flex-col items-start gap-3 py-8">
        <p className="text-zinc-600 dark:text-zinc-400">
          {filtered ? "Ningún contacto coincide con la búsqueda." : "Aún no hay contactos."}
        </p>
        {filtered ? null : (
          <Link href={NEW_CONTACT_PATH} className={buttonClasses("primary")}>
            Crear el primero
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-zinc-600 dark:text-zinc-400" role="status">
        {page.total === 1 ? "1 contacto" : `${page.total} contactos`}
      </p>
      {page.items.length === 0 ? (
        <p className="text-zinc-600 dark:text-zinc-400">
          Esta página no tiene resultados.{" "}
          <Link href={pageHref(query, 1)} className="underline">
            Ir a la primera página
          </Link>
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
          {page.items.map((contact) => (
            <ContactListItem key={contact.id} contact={contact} />
          ))}
        </ul>
      )}
      <Pagination page={page} query={query} />
    </div>
  );
}
