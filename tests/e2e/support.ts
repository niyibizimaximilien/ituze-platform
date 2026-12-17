import { readFileSync } from "node:fs";
import { expect, test as base, type Page } from "@playwright/test";
import { stateFile, type Account } from "./global-setup";

type Ids = {
  organizationId: string;
  property: string;
  unit: string;
  tenant: string;
  lease: string;
  payment: string;
  repair: string;
  expense: string;
  conversation: string | null;
  role: string;
  member: string;
};
export type Fixtures = {
  sample: Ids & { portal: { tenant: string; ownPayment: string; otherPayment: string; otherRepair: string | null } };
  rival: Ids & { receipt: string };
};

let cached: Fixtures | null = null;
export function ids(): Fixtures {
  return (cached ??= JSON.parse(readFileSync("tests/e2e/.fixtures.json", "utf8")));
}

/** `test.use(as("finance"))` starts every test in the file signed in as that account. */
export const as = (account: Account) => ({ storageState: stateFile(account) });

/** Text that only appears when a page crashed or Next.js showed its error screen. */
const CRASH = /Application error|Unhandled Runtime Error|Internal Server Error|This page couldn.t load|a server-side exception/i;

/**
 * Open a page and check it is healthy: a 2xx/3xx answer, no crash screen, no
 * uncaught script errors, and (on any viewport) nothing wider than the screen.
 */
export async function openHealthy(page: Page, path: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const started = Date.now();
  const res = await page.goto(path, { waitUntil: "load" });
  // Pages stream in: wait until the loading skeleton has been replaced by real content.
  await expect(page.locator('[role="status"][aria-label="Loading"]')).toHaveCount(0, { timeout: 20_000 });
  const ms = Date.now() - started;
  expect(res, `${path} answered`).not.toBeNull();
  expect(res!.status(), `${path} status`).toBeLessThan(400);
  await expect(page.locator("body")).not.toContainText(CRASH);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${path} is wider than the screen by ${overflow}px`).toBeLessThanOrEqual(1);
  expect(errors, `${path} script errors`).toEqual([]);
  return { ms, status: res!.status() };
}

/** A page that must refuse: 404, the not-found screen, or the no-access screen. Never the record itself. */
export async function expectRefused(page: Page, path: string, secret?: string | RegExp, landing: string[] = ["/no-access", "/login"]) {
  const res = await page.goto(path);
  const status = res?.status() ?? 0;
  await page.waitForLoadState("networkidle");
  await expect(page.locator('[role="status"][aria-label="Loading"]')).toHaveCount(0, { timeout: 20_000 });
  const body = await page.locator("body").innerText();
  const refused = status === 404 || status === 403 || /not found|could not be found|no access|don.t have (permission|access)|couldn.t find|doesn.t exist/i.test(body) || landing.some((l) => new URL(page.url()).pathname.startsWith(l));
  expect(refused, `${path} should be refused (status ${status}, landed on ${page.url()})`).toBe(true);
  if (secret) expect(body).not.toMatch(secret);
}

export const test = base;
export { expect };
