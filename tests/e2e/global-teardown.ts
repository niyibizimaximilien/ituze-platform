import { execSync } from "node:child_process";

/** After every browser test has created, paid, reversed and deleted things: the database must still pass validation. */
export default function globalTeardown() {
  const DB = process.env.E2E_DATABASE_URL ?? "postgresql://ituze:ituze@localhost:5432/ituze_e2e";
  execSync("npx tsx scripts/db-check.ts", { stdio: "inherit", env: { ...process.env, DATABASE_URL: DB } });
}
