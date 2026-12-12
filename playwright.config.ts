// Pruebas end-to-end en un navegador real (docs/architecture.md §5, job `e2e` del CI).
// .env en local; en CI las variables vienen del workflow (dotenv no pisa las que ya existen).
import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";
import { resolveTestDatabase } from "./scripts/lib/test-database";

/**
 * La app de las pruebas usa la BD de PRUEBAS, nunca la de desarrollo: mismas salvaguardas que
 * `npm run db:test:reset` (falta la variable, el nombre no termina en _test o es la de
 * DATABASE_URL → no arranca).
 */
const testDatabase = resolveTestDatabase(process.env);

/** Puerto propio para no chocar con `npm run dev` (3000). */
const E2E_PORT = 3100;
const BASE_URL = `http://localhost:${E2E_PORT}`;

/** Fotos subidas por las pruebas: fuera de public/ y aparte de las de desarrollo (/storage/ está en .gitignore). */
const E2E_STORAGE_DIR = "./storage/e2e-photos";

/** Construir y arrancar la app de producción tarda; en CI, más. */
const WEB_SERVER_TIMEOUT_MS = 5 * 60 * 1000;

export default defineConfig({
  testDir: "./e2e",
  // Comparten la BD y el límite de escrituras por usuario (spec §7): una prueba a la vez.
  fullyParallel: false,
  workers: 1,
  // Sin reintentos: una prueba inestable se arregla, no se repite hasta que pase.
  retries: 0,
  forbidOnly: process.env.CI !== undefined,
  reporter: process.env.CI === undefined ? "list" : [["github"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    locale: "es-PE",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Build de producción, igual que en un despliegue: cookie `__Host-sesion`, prerender parcial.
    command: `npm run build && npm run start -- -p ${E2E_PORT}`,
    url: `${BASE_URL}/login`,
    timeout: WEB_SERVER_TIMEOUT_MS,
    // Siempre una app recién construida con el código actual y apuntando a la BD de pruebas.
    reuseExistingServer: false,
    env: {
      DATABASE_URL: testDatabase.url,
      STORAGE_DIR: E2E_STORAGE_DIR,
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
