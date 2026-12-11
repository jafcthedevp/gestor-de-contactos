import "server-only";
import { env } from "./env";
import { createPhotoStorage, type PhotoStorage } from "./file-storage";

/** Fotos de contactos en STORAGE_DIR (fuera de `public/`; lo verifica env.ts). */
export const photoStorage: PhotoStorage = createPhotoStorage(env.STORAGE_DIR);
