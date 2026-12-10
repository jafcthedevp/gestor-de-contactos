// Configuración de Prisma 7. Prisma ya no carga .env por sí solo: lo hace dotenv aquí.
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // env() lanza un error si la variable no existe (process.env devolvería undefined en silencio).
    url: env("DATABASE_URL"),
  },
});
