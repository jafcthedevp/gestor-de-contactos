import { crc32, deflateSync } from "node:zlib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  PHOTO_DIMENSIONS_MESSAGE,
  PHOTO_FORMAT_MESSAGE,
  PHOTO_UNREADABLE_MESSAGE,
  processPhoto,
} from "./photo-processing";

/** R9, escritos como literales: si alguien cambia las constantes del código, estas pruebas fallan. */
const SPEC_MAX_BYTES = 2 * 1024 * 1024;
const SPEC_MAX_DIMENSION = 4000;
const SPEC_OUTPUT_SIZE = 160;

const RED = { r: 255, g: 0, b: 0 };
const BLUE = { r: 0, g: 0, b: 255 };

/** Imagen de un color. Sin límite de píxeles: es el generador de la prueba, no el código probado. */
function solid(width: number, height: number, background = RED) {
  return sharp({ create: { width, height, channels: 3, background }, limitInputPixels: false });
}

/**
 * Bomba de descompresión: PNG completo y válido de `side`×`side` píxeles en escala de grises de 1 bit,
 * todo negro, armado a mano. Pesa pocos KB pero son cientos de millones de píxeles al decodificarlo.
 * No se genera con sharp: comprimir 20 000×20 000 en RGB tarda segundos (más que el límite de la
 * prueba en el CI) y lo lento era el generador, no el código probado. Así tarda ~250 ms.
 */
function decompressionBombPng(side: number): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, checksum]);
  };
  const header = Buffer.alloc(13); // compresión, filtro y entrelazado: 0
  header.writeUInt32BE(side, 0);
  header.writeUInt32BE(side, 4);
  header.writeUInt8(1, 8); // 1 bit por píxel
  header.writeUInt8(0, 9); // escala de grises
  const bytesPerRow = 1 + Math.ceil(side / 8); // byte de filtro + 8 píxeles por byte
  const pixels = deflateSync(Buffer.alloc(bytesPerRow * side), { level: 9 });
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, chunk("IHDR", header), chunk("IDAT", pixels), chunk("IEND", Buffer.alloc(0))]);
}

async function messageOf(input: Uint8Array): Promise<string | undefined> {
  const result = await processPhoto(input);
  return result.ok ? undefined : result.error.fieldErrors?.photo?.[0];
}

describe("processPhoto (R9)", () => {
  it.each([
    ["JPEG", () => solid(800, 600).jpeg().toBuffer()],
    ["PNG", () => solid(300, 900).png().toBuffer()],
    ["WebP", () => solid(1000, 1000).webp().toBuffer()],
  ])("acepta %s y lo convierte en WebP de 160×160", async (_label, make) => {
    const result = await processPhoto(await make());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const metadata = await sharp(result.value).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: SPEC_OUTPUT_SIZE, height: SPEC_OUTPUT_SIZE });
  });

  it("elimina EXIF (GPS, cámara) y demás metadatos", async () => {
    const withGps = await solid(640, 480)
      .jpeg()
      .withExif({
        IFD0: { Make: "CamaraDePrueba", Copyright: "dato-privado" },
        IFD3: { GPSLatitudeRef: "S", GPSLatitude: "12/1 2/1 0/1", GPSLongitudeRef: "W", GPSLongitude: "77/1 1/1 0/1" },
      })
      .toBuffer();
    expect((await sharp(withGps).metadata()).exif).toBeDefined();

    const result = await processPhoto(withGps);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const metadata = await sharp(result.value).metadata();
    expect(metadata.exif).toBeUndefined();
    expect(metadata.icc).toBeUndefined();
    expect(metadata.xmp).toBeUndefined();
    expect(result.value.includes("dato-privado")).toBe(false);
  });

  it("gira la foto según la orientación EXIF antes de descartarla", async () => {
    // Mitad izquierda roja, derecha azul; orientación 6 = mostrar girada 90° a la derecha,
    // así que al verla la mitad roja queda arriba y la azul abajo.
    const left = await solid(50, 100, RED).png().toBuffer();
    const photo = await solid(100, 100, BLUE)
      .composite([{ input: left, left: 0, top: 0 }])
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();

    const result = await processPhoto(photo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { data, info } = await sharp(result.value).raw().toBuffer({ resolveWithObject: true });
    const pixel = (x: number, y: number) => {
      const offset = (y * info.width + x) * info.channels;
      return { r: data[offset] ?? 0, b: data[offset + 2] ?? 0 };
    };
    const quarter = SPEC_OUTPUT_SIZE / 4;
    expect(pixel(quarter, quarter).r).toBeGreaterThan(200); // arriba: rojo
    expect(pixel(quarter, SPEC_OUTPUT_SIZE - quarter).b).toBeGreaterThan(200); // abajo: azul
  });

  it.each([
    ["texto con nombre .jpg", () => Promise.resolve(Buffer.from("no soy una imagen"))],
    ["GIF", () => solid(10, 10).gif().toBuffer()],
    ["SVG", () => Promise.resolve(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))],
    ["TIFF", () => solid(10, 10).tiff().toBuffer()],
  ])("rechaza %s por sus magic bytes", async (_label, make) => {
    expect(await messageOf(await make())).toBe(PHOTO_FORMAT_MESSAGE);
  });

  it("rechaza una cabecera PNG seguida de basura", async () => {
    const fake = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
    expect(await messageOf(fake)).toBe(PHOTO_UNREADABLE_MESSAGE);
  });

  it("rechaza un JPEG truncado", async () => {
    const full = await solid(800, 600).jpeg().toBuffer();
    expect(await messageOf(full.subarray(0, full.length / 2))).toBe(PHOTO_UNREADABLE_MESSAGE);
  });

  it(`acepta ${SPEC_MAX_DIMENSION}×${SPEC_MAX_DIMENSION} y rechaza 1 px más por lado`, async () => {
    expect((await processPhoto(await solid(SPEC_MAX_DIMENSION, SPEC_MAX_DIMENSION).png().toBuffer())).ok).toBe(true);
    expect(await messageOf(await solid(SPEC_MAX_DIMENSION + 1, 10).png().toBuffer())).toBe(PHOTO_DIMENSIONS_MESSAGE);
    expect(await messageOf(await solid(10, SPEC_MAX_DIMENSION + 1).png().toBuffer())).toBe(PHOTO_DIMENSIONS_MESSAGE);
  });

  it("rechaza una bomba de descompresión (pocos KB, millones de píxeles) sin decodificarla", async () => {
    const bomb = decompressionBombPng(20_000);
    expect(bomb.length).toBeLessThan(SPEC_MAX_BYTES);
    // Es una imagen real, no solo una cabecera: sharp la reconoce con sus 400 millones de píxeles.
    expect(await sharp(bomb, { limitInputPixels: false }).metadata()).toMatchObject({ format: "png", width: 20_000, height: 20_000 });
    expect(await messageOf(bomb)).toBe(PHOTO_DIMENSIONS_MESSAGE);
  });

  it(`rechaza más de 2 MB aunque sea una imagen válida`, async () => {
    const tooBig = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(SPEC_MAX_BYTES - 2)]);
    expect(tooBig.length).toBe(SPEC_MAX_BYTES + 1);
    expect(await messageOf(tooBig)).toMatch(/2 MB/);
  });
});
