// Configuración de Prisma 7. Prisma ya no carga .env por sí solo: lo hace dotenv aquí.
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    // `npm run db:seed`. react-server: el seed usa código con `import "server-only"`, que fuera
    // de Next solo se puede importar con esa condición (igual que en el servidor de Next).
    seed: "tsx --conditions=react-server --env-file-if-exists=.env prisma/seed.ts",
  },
  datasource: {
    // env() lanza un error si la variable no existe (process.env devolvería undefined en silencio).
    url: env("DATABASE_URL"),
  },
});
