/**
 * IP del cliente a partir de `X-Forwarded-For`.
 *
 * - Con `next start` sin proxy delante, Next pone la IP del socket en esa cabecera **solo si el
 *   cliente no la envió** (`??=`), así que un cliente directo puede falsificarla.
 * - En producción la app va detrás de un proxy inverso que agrega la IP real **al final**
 *   (`$proxy_add_x_forwarded_for` en nginx) o reescribe la cabecera; por eso se toma el último
 *   valor, que es el que puso nuestro proxy y no el que inventó el cliente.
 */
export const UNKNOWN_IP = "desconocida";

export function clientIpFromForwardedFor(header: string | null): string {
  if (header === null) return UNKNOWN_IP;
  const hops = header
    .split(",")
    .map((hop) => hop.trim())
    .filter((hop) => hop.length > 0);
  return hops.at(-1) ?? UNKNOWN_IP;
}
