import { execSync } from "node:child_process";

/**
 * Integration tests run against TEST_DATABASE_URL (default: local ituze_test).
 * Migrations are applied fresh; tables are truncated between test files.
 */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgresql://ituze:ituze@localhost:5432/ituze_test";
  process.env.DATABASE_URL = url;
  execSync("npx prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
}
