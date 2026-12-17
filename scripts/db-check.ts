/**
 * Database validation. Read-only: runs every rule in
 * src/server/integrity-checks.ts against DATABASE_URL and prints what breaks.
 *
 *   npm run db:check            exit code 1 if any "error" rule fails
 *   npm run db:check -- --json  machine-readable output
 */
import "dotenv/config";
import pg from "pg";
import { INTEGRITY_CHECKS } from "../src/server/integrity-checks";

async function main() {
  const json = process.argv.includes("--json");
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  await client.query("BEGIN READ ONLY");
  const results = [];
  for (const c of INTEGRITY_CHECKS) {
    const { rows } = await client.query(`SELECT * FROM (${c.sql}) q LIMIT 20`);
    results.push({ key: c.key, severity: c.severity, description: c.description, count: rows.length, sample: rows.slice(0, 5) });
  }
  await client.query("ROLLBACK");
  await client.end();

  const failed = results.filter((r) => r.count > 0);
  if (json) console.log(JSON.stringify(results, null, 2));
  else {
    for (const r of results) console.log(`${r.count === 0 ? "ok  " : r.severity === "error" ? "FAIL" : "warn"}  ${r.key.padEnd(34)} ${r.count === 0 ? "" : `${r.count}${r.count === 20 ? "+" : ""} row(s): ${r.description}`}`);
    console.log(`\n${results.length} checks, ${failed.filter((r) => r.severity === "error").length} failing, ${failed.filter((r) => r.severity === "warning").length} warnings`);
  }
  if (failed.some((r) => r.severity === "error")) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
