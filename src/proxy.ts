import { NextResponse, type NextRequest } from "next/server";
import { isWellFormedSessionToken } from "@/lib/session-token";
import { SESSION_COOKIE_NAME, activeSessionCookieOptions } from "@/server/session-config";

/**
 * Chequeo OPTIMISTA (spec §6): solo mira si hay una cookie con forma de token; no consulta la BD
 * (corre en cada petición, incluidas las de prefetch). La barrera real es `requireUser()`.
 *
 * Hace dos cosas:
 * 1. Sin cookie y fuera de /login → redirige a /login sin renderizar nada.
 * 2. Con cookie, en navegaciones GET → renueva su `Max-Age`. La vigencia real la decide la BD
 *    (renovación deslizante en `validateSessionToken`); la cookie solo debe durar al menos lo
 *    mismo. No se toca en POST: ahí corren las Server Actions, y el logout borra la cookie en
 *    esa misma respuesta.
 *
 * /login no redirige al inicio aunque haya cookie: si la cookie está vencida en la BD, el inicio
 * mandaría de vuelta a /login y quedaría un bucle. Esa decisión la toma la página con la BD.
 */
const PUBLIC_PATHS: ReadonlySet<string> = new Set(["/login"]);

export function proxy(request: NextRequest): NextResponse {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const hasSessionCookie = token !== undefined && isWellFormedSessionToken(token);

  if (!hasSessionCookie) {
    if (PUBLIC_PATHS.has(request.nextUrl.pathname)) return NextResponse.next();
    return NextResponse.redirect(new URL("/login", request.nextUrl));
  }

  const response = NextResponse.next();
  if (request.method === "GET") {
    response.cookies.set(SESSION_COOKIE_NAME, token, activeSessionCookieOptions());
  }
  return response;
}

export const config = {
  // Todo salvo archivos estáticos de Next y el favicon.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
