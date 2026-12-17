/**
 * Before deploying: checks the settings in the environment (or .env) and the
 * database. Read-only.
 *
 *   npm run deploy:check
 */
import "dotenv/config";
import { readdirSync } from "node:fs";
import pg from "pg";
import { checkDeployConfig } from "../src/server/deploy-config";

async function main() {
  const env = { ...process.env, NODE_ENV: process.env.CHECK_AS_DEVELOPMENT ? process.env.NODE_ENV : "production" };
  const issues = checkDeployConfig(env);
  for (const i of issues) console.log(`${i.severity === "error" ? "FAIL" : "warn"}  ${i.setting}: ${i.problem}`);
  if (!issues.length) console.log("ok    settings");

  if (process.env.DATABASE_URL) {
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    const { rows } = await client.query<{ migration_name: string }>(`SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`);
    await client.end();
    const applied = new Set(rows.map((r) => r.migration_name));
    const pending = readdirSync("prisma/migrations", { withFileTypes: true }).filter((d) => d.isDirectory() && !applied.has(d.name)).map((d) => d.name);
    if (pending.length) {
      console.log(`FAIL  database: ${pending.length} migration(s) not applied yet (${pending.join(", ")}). Run: npm run db:deploy`);
      issues.push({ setting: "migrations", severity: "error", problem: "pending" });
    } else console.log(`ok    database: all ${applied.size} migrations applied`);
  }
  if (issues.some((i) => i.severity === "error")) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
