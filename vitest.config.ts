import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgresql://ituze:ituze@localhost:5432/ituze_test";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    env: { DATABASE_URL: TEST_DB, TEST_DATABASE_URL: TEST_DB },
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    fileParallelism: false, // integration tests share one database
    testTimeout: 20_000,
  },
});
