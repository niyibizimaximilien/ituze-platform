import { execSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium, type FullConfig } from "@playwright/test";
import pg from "pg";

const DB = process.env.E2E_DATABASE_URL ?? "postgresql://ituze:ituze@localhost:5432/ituze_e2e";

/** Accounts the specs sign in as. All share the sample password except the rival owner. */
export const ACCOUNTS = {
  owner: { email: "demo@ituze.rw", password: "Demo2026!" },
  manager: { email: "claudine@demo.ituze.rw", password: "Demo2026!" },
  finance: { email: "eric@demo.ituze.rw", password: "Demo2026!" },
  technician: { email: "patrick@demo.ituze.rw", password: "Demo2026!" },
  tenant: { email: "tenant@demo.ituze.rw", password: "Demo2026!" },
  rival: { email: "rival@e2e.ituze.rw", password: "Rival2026!" },
  admin: { email: "admin@e2e.ituze.rw", password: "Console2026!" },
} as const;
export type Account = keyof typeof ACCOUNTS;
export const stateFile = (a: Account) => `tests/e2e/.auth/${a}.json`;

/**
 * Fresh database for every run: drop everything, apply migrations, seed the
 * sample organization and a rival one, then sign each account in once and keep
 * its cookie so specs start signed in.
 */
export default async function globalSetup(config: FullConfig) {
  const name = new URL(DB).pathname.slice(1);
  if (!/test|e2e/i.test(name)) throw new Error(`Refusing to wipe database "${name}": E2E_DATABASE_URL must name a throwaway database (containing "test" or "e2e").`);

  const client = new pg.Client({ connectionString: DB });
  await client.connect();
  await client.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  await client.end();

  const env = { ...process.env, DATABASE_URL: DB, NODE_ENV: "development" as const };
  execSync("npx prisma migrate deploy", { stdio: "inherit", env });
  execSync("npx tsx --conditions=react-server prisma/seed.ts", { stdio: "inherit", env });
  execSync("npx tsx --conditions=react-server tests/e2e/prepare.ts", { stdio: "inherit", env });

  const baseURL = config.projects[0].use.baseURL!;
  mkdirSync("tests/e2e/.auth", { recursive: true });
  const browser = await chromium.launch();
  for (const account of Object.keys(ACCOUNTS) as Account[]) {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    // The server may still be starting on the first account.
    for (let i = 0; ; i++) {
      try {
        await page.goto("/login", { timeout: 60_000 });
        break;
      } catch (e) {
        if (i > 5) throw e;
        await page.waitForTimeout(2000);
      }
    }
    await page.getByLabel("Email or phone").fill(ACCOUNTS[account].email);
    await page.getByLabel("Password", { exact: true }).fill(ACCOUNTS[account].password);
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000, waitUntil: "commit" });
    await context.storageState({ path: stateFile(account) });
    await context.close();
  }
  await browser.close();
}
