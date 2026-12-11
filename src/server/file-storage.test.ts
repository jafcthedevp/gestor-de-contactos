import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPhotoStorage, type PhotoStorage } from "./file-storage";

let directory: string;
let storage: PhotoStorage;

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "fotos-"));
  storage = createPhotoStorage(directory);
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

const BYTES = Uint8Array.from([1, 2, 3, 4]);

describe("createPhotoStorage", () => {
  it("guarda con un nombre UUID .webp y lo vuelve a leer", async () => {
    const key = await storage.save(BYTES);
    expect(key).toMatch(/^[0-9a-f-]{36}\.webp$/);
    expect(await storage.read(key)).toEqual(Buffer.from(BYTES));
    // Sin temporales sueltos.
    expect(await readdir(directory)).toEqual([key]);
  });

  it("dos fotos nunca comparten nombre", async () => {
    expect(await storage.save(BYTES)).not.toBe(await storage.save(BYTES));
  });

  it("crea la carpeta si no existe", async () => {
    const nested = createPhotoStorage(path.join(directory, "sub", "fotos"));
    const key = await nested.save(BYTES);
    expect(await nested.read(key)).toEqual(Buffer.from(BYTES));
  });

  it("borra, y borrar dos veces no falla", async () => {
    const key = await storage.save(BYTES);
    await storage.remove(key);
    expect(await storage.read(key)).toBeNull();
    await expect(storage.remove(key)).resolves.toBeUndefined();
  });

  it("una clave válida sin archivo devuelve null", async () => {
    expect(await storage.read("0190c9a0-0000-4000-8000-000000000001.webp")).toBeNull();
  });

  it.each([
    "../secreto.webp",
    "..\\secreto.webp",
    "sub/0190c9a0-0000-4000-8000-000000000001.webp",
    "0190c9a0-0000-4000-8000-000000000001.png",
    "0190c9a0-0000-4000-8000-000000000001.webp.tmp",
    "",
  ])("no lee ni borra fuera del formato de clave: %j", async (key) => {
    // Un archivo con ese nombre exacto en la carpeta padre no debe alcanzarse.
    await writeFile(path.join(path.dirname(directory), "secreto.webp"), "privado");
    expect(await storage.read(key)).toBeNull();
    await expect(storage.remove(key)).resolves.toBeUndefined();
    await rm(path.join(path.dirname(directory), "secreto.webp"), { force: true });
  });
});
