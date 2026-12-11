import { describe, expect, it } from "vitest";
import { detectImageFormat } from "./image-signature";

const bytes = (...values: number[]) => Uint8Array.from(values);
const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0));

describe("detectImageFormat (R9: magic bytes)", () => {
  it.each([
    ["JPEG", bytes(0xff, 0xd8, 0xff, 0xe0, 0x00), "jpeg"],
    ["PNG", bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00), "png"],
    ["WebP", bytes(...ascii("RIFF"), 0x10, 0x00, 0x00, 0x00, ...ascii("WEBPVP8 ")), "webp"],
  ])("reconoce %s", (_label, input, expected) => {
    expect(detectImageFormat(input)).toBe(expected);
  });

  it.each([
    ["vacío", bytes()],
    ["texto con extensión .jpg", Uint8Array.from(ascii("hola, no soy una imagen"))],
    ["GIF", Uint8Array.from(ascii("GIF89a"))],
    ["SVG (puede llevar scripts)", Uint8Array.from(ascii('<svg xmlns="http://www.w3.org/2000/svg">'))],
    ["PDF", Uint8Array.from(ascii("%PDF-1.7"))],
    ["RIFF que no es WebP (WAV)", bytes(...ascii("RIFF"), 0x10, 0x00, 0x00, 0x00, ...ascii("WAVE"))],
    ["JPEG cortado", bytes(0xff, 0xd8)],
    ["PNG con un byte cambiado", bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0b)],
  ])("rechaza %s", (_label, input) => {
    expect(detectImageFormat(input)).toBeNull();
  });
});
