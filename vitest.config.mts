import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

const INTEGRATION_TESTS = "src/**/*.int.test.ts";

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
          include: ["src/**/*.test.ts"],
          exclude: [INTEGRATION_TESTS],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: [INTEGRATION_TESTS],
          // Variables de .env (en local) o del entorno (en CI). Necesitan una BD con las migraciones.
          env: loadEnv("", process.cwd(), ""),
          // Las pruebas comparten la BD: un archivo a la vez.
          fileParallelism: false,
        },
      },
    ],
  },
});
