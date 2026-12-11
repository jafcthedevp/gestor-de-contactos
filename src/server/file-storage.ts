import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { PHOTO_KEY_EXTENSION, isPhotoKey } from "@/lib/photo";

/**
 * Fotos en disco (CLAUDE.md: fuera de `public/`, nombre UUID, servidas por una ruta autenticada).
 * Se crea con la carpeta como parámetro para poder probarla con una carpeta temporal; la de la app
 * está en `storage.ts` (STORAGE_DIR).
 */
export type PhotoStorage = {
  /** Guarda bytes ya procesados (WebP de R9) y devuelve su clave. */
  save(bytes: Uint8Array): Promise<string>;
  /** Bytes de la foto, o null si la clave no tiene el formato esperado o el archivo no existe. */
  read(key: string): Promise<Buffer | null>;
  /** Borra la foto. Si ya no existe, no hace nada (el objetivo, que no esté, ya se cumple). */
  remove(key: string): Promise<void>;
};

function isFileNotFound(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

/*
 * `turbopackIgnore` en cada acceso al disco: la carpeta se conoce recién al ejecutar (STORAGE_DIR).
 * Sin el comentario, Turbopack no sabe qué archivos lee y copia todo el proyecto al build (ver
 * node_modules/next/dist/docs/app/guides/lazy-loading.md). Las fotos no son parte del código.
 */
export function createPhotoStorage(directory: string): PhotoStorage {
  const root = path.resolve(directory);

  /** Ruta del archivo de una clave válida. La clave ya excluye `/`, `\` y `..`; esto es otro candado. */
  function fileOf(key: string): string | null {
    if (!isPhotoKey(key)) return null;
    const file = path.join(root, key);
    return path.dirname(file) === root ? file : null;
  }

  return {
    async save(bytes) {
      await mkdir(/* turbopackIgnore: true */ root, { recursive: true });
      const key = `${randomUUID()}${PHOTO_KEY_EXTENSION}`;
      const file = fileOf(key);
      if (file === null) throw new Error("randomUUID generó una clave de foto inválida");
      // Se escribe a un temporal y se renombra: nadie puede leer un archivo a medio escribir.
      const temporary = `${file}.${randomUUID()}.tmp`;
      await writeFile(/* turbopackIgnore: true */ temporary, bytes, { flag: "wx" });
      await rename(/* turbopackIgnore: true */ temporary, file);
      return key;
    },

    async read(key) {
      const file = fileOf(key);
      if (file === null) return null;
      try {
        return await readFile(/* turbopackIgnore: true */ file);
      } catch (error) {
        if (isFileNotFound(error)) return null;
        throw error;
      }
    },

    async remove(key) {
      const file = fileOf(key);
      if (file === null) return;
      // `force`: un archivo que ya no está no es un error; cualquier otro fallo (permisos) sí.
      await rm(/* turbopackIgnore: true */ file, { force: true });
    },
  };
}
