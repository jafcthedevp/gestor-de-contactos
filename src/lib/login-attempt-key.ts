/**
 * Spec §7: clave del contador de contraseñas fallidas, la pareja correo + IP (no la cuenta sola,
 * para que un atacante no pueda dejar sin acceso al usuario real). Spec §6 / R16: el cambio de
 * correo usa la MISMA clave (correo actual + IP), así una sesión abierta no da intentos extra.
 * JSON en vez de concatenar: ningún correo o IP puede fabricar la clave de otra pareja.
 */
export function loginAttemptKey(email: string, ip: string): string {
  return JSON.stringify([email, ip]);
}
