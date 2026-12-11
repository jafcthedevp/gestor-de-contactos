import { redirect } from "next/navigation";
import { CONTACTS_PATH } from "@/features/contacts/paths";

/** El inicio es el listado de contactos. Sin sesión, el proxy ya mandó a /login. */
export default function HomePage(): never {
  redirect(CONTACTS_PATH);
}
