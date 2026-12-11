import { getContactPhotoFile } from "@/features/contacts/queries";

/**
 * R9: sirve la foto de un contacto SOLO con sesión (`getContactPhotoFile` empieza con
 * `requireUser()`; sin sesión válida redirige a /login). Las fotos viven fuera de `public/`.
 *
 * Caché: `private, no-cache` → el navegador guarda la imagen pero pregunta cada vez, así que una
 * sesión cerrada deja de ver fotos. La clave es un UUID que nunca se reutiliza (otra foto = otra
 * clave), por eso sirve como ETag: si no cambió, la respuesta es un 304 sin cuerpo.
 */

const SECURITY_HEADERS = {
  "Cache-Control": "private, no-cache",
  // La respuesta es una imagen y nada más: el navegador no debe adivinar otro tipo ni ejecutar nada.
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
} as const;

const NOT_FOUND = () => new Response(null, { status: 404, headers: SECURITY_HEADERS });

export async function GET(request: Request, { params }: RouteContext<"/api/photos/[key]">): Promise<Response> {
  const { key } = await params;
  const photo = await getContactPhotoFile(key);
  if (photo === null) return NOT_FOUND();

  const etag = `"${key}"`;
  const headers = { ...SECURITY_HEADERS, ETag: etag };
  if (request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers });

  return new Response(new Uint8Array(photo), {
    headers: { ...headers, "Content-Type": "image/webp", "Content-Length": String(photo.byteLength) },
  });
}
