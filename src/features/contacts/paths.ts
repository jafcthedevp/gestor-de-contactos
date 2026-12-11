/** Rutas de contactos, en un solo lugar (páginas, enlaces y redirecciones). */
export const CONTACTS_PATH = "/contacts";
export const NEW_CONTACT_PATH = "/contacts/new";

export function contactPath(id: string): string {
  return `${CONTACTS_PATH}/${encodeURIComponent(id)}`;
}

export function editContactPath(id: string): string {
  return `${contactPath(id)}/edit`;
}

/** R9: las fotos se sirven solo con sesión, por `app/api/photos/[key]/route.ts`. */
export const PHOTOS_PATH = "/api/photos";

export function contactPhotoPath(photoKey: string): string {
  return `${PHOTOS_PATH}/${encodeURIComponent(photoKey)}`;
}
