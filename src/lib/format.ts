/**
 * Las fechas se muestran en hora de Perú: la empresa está en Perú y el servidor puede correr en
 * otra zona (UTC en un contenedor), así que no se depende de la zona del sistema.
 */
export const DISPLAY_LOCALE = "es-PE";
export const DISPLAY_TIME_ZONE = "America/Lima";

const dateTimeFormat = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: DISPLAY_TIME_ZONE,
});

export function formatDateTime(date: Date): string {
  return dateTimeFormat.format(date);
}
