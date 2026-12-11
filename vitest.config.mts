import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

const INTEGRATION_TESTS = "src/**/*.int.test.ts";

// Variables de .env (en local) o del entorno (en CI).
const fileEnv = loadEnv("", process.cwd(), "");

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Las pruebas corren en el servidor (Node), igual que el código con `import "server-only"`.
      // Next resuelve ese paquete a un archivo vacío con la condición `react-server`; aquí igual.
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
          exclude: [INTEGRATION_TESTS],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: [INTEGRATION_TESTS],
          // Corren contra la BD de pruebas (`npm run db:test:reset`), nunca contra la de desarrollo:
          // el código lee DATABASE_URL, así que aquí apunta a TEST_DATABASE_URL.
          env: { ...fileEnv, DATABASE_URL: fileEnv.TEST_DATABASE_URL ?? "" },
          // Antes de la primera prueba: se niega si TEST_DATABASE_URL falta o es la BD de desarrollo.
          globalSetup: ["./scripts/lib/integration-global-setup.ts"],
          // Las pruebas comparten la BD: un archivo a la vez.
          fileParallelism: false,
        },
      },
    ],
  },
});
