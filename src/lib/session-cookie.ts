/**
 * Cookie de sesión (spec §6). La usan el servidor (al crear/borrar la sesión) y el proxy (al
 * renovar su duración), así que su nombre y opciones viven en un solo lugar.
 *
 * En producción se usa el prefijo `__Host-`: el navegador solo la acepta si es `Secure`,
 * con `Path=/` y sin `Domain`, así que un subdominio no puede pisarla. En desarrollo (http)
 * ese prefijo haría que el navegador la rechace, por eso se usa sin prefijo.
 */
export type SessionCookieOptions = {
  readonly httpOnly: true;
  readonly secure: boolean;
  readonly sameSite: "lax";
  readonly path: "/";
  readonly maxAge: number;
};

export function sessionCookieName(isProduction: boolean): string {
  return isProduction ? "__Host-sesion" : "sesion";
}

export function sessionCookieOptions(isProduction: boolean, maxAgeSeconds: number): SessionCookieOptions {
  return {
    httpOnly: true, // JavaScript del navegador no puede leerla (mitiga robo por XSS)
    secure: isProduction, // solo por HTTPS en producción
    sameSite: "lax", // no se envía en POST desde otros sitios (CSRF)
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
