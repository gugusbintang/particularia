import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  test: { include: ["tests/*.live.test.ts"], testTimeout: 60_000 },
});
