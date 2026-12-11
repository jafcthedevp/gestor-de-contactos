import { loadEnv } from "vite";
import { resolveTestDatabase } from "./test-database";

/** globalSetup del proyecto `integration` (vitest.config.ts): mismas salvaguardas que el reset. */
export default function setup(): void {
  resolveTestDatabase(loadEnv("", process.cwd(), ""));
}
