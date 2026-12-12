import { randomInt } from "node:crypto";

/**
 * Datos válidos y distintos en cada ejecución: las pruebas no dependen de lo que ya haya en la BD
 * de pruebas ni chocan con el DNI único (R3) o los móviles únicos de usuario (R16).
 */

const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const UNIQUE_WORD_LENGTH = 8;

/** Una palabra de letras al azar, válida como nombre o apellido (R1: solo letras). */
export function uniqueWord(): string {
  const letters = Array.from({ length: UNIQUE_WORD_LENGTH }, () => LETTERS[randomInt(LETTERS.length)] ?? "a").join("");
  return letters.charAt(0).toUpperCase() + letters.slice(1);
}

function randomDigits(count: number): string {
  return Array.from({ length: count }, () => String(randomInt(10))).join("");
}

/** R2: 8 dígitos. */
export function randomDni(): string {
  return randomDigits(8);
}

/** R5 (+51): 9 dígitos que empiezan en 9, sin prefijo. */
export function randomMobileNumber(): string {
  return `9${randomDigits(8)}`;
}

/** Cómo lo muestra la app (`formatMobileForDisplay`): `+51 987 654 321`. */
export function displayedMobile(number: string): string {
  return `+51 ${number.slice(0, 3)} ${number.slice(3, 6)} ${number.slice(6)}`;
}
