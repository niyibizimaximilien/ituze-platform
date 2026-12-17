import { mkdirSync, writeFileSync } from "node:fs";
import { as, expect, ids, openHealthy, test } from "./support";

/**
 * Every screen opens without errors and fits the screen, on a phone and on a
 * desktop, for the account that uses it. Each page's load time is written to
 * test-results/timings-<project>.json, and a full-page screenshot to
 * test-results/screens/<project>/.
 */
const timings: Record<string, number> = {};

function staffRoutes() {
  const s = ids().sample;
  return [
    "/dashboard",
    "/properties", `/properties/${s.property}`, `/properties/${s.property}/edit`, "/properties/new",
    "/units", "/units/occupied", "/units/new", `/units/${s.unit}`, `/units/${s.unit}/edit`,
    "/tenants", `/tenants/${s.tenant}`, `/tenants/${s.tenant}/edit`, "/tenants/new",
    "/leases", "/leases/new", `/leases/${s.lease}`, `/leases/${s.lease}/edit`, `/leases/${s.lease}/renew`,
    "/payments", "/payments/new", "/payments/history", "/payments/due", `/payments/${s.payment}`, `/receipts/${s.payment}`,
    "/arrears", `/arrears/${s.tenant}`,
    "/maintenance", "/maintenance?tab=done", "/maintenance/new", `/maintenance/${s.repair}`,
    "/expenses", "/expenses/new", `/expenses/${s.expense}`,
    "/reports", "/reports?tab=expenses", "/reports?tab=properties",
    "/notifications", "/messages", "/messages/new", ...(s.conversation ? [`/messages/${s.conversation}`] : []),
    "/team", "/team/invite", `/team/${s.member}`, "/team/roles", "/team/roles/new", `/team/roles/${s.role}`,
    "/settings", "/settings/profile", "/settings/security", "/settings/notifications", "/settings/organization", "/settings/payments", "/settings/legal",
    "/search?q=a", "/help",
  ];
}

function portalRoutes() {
  const p = ids().sample.portal;
  return ["/portal", "/portal/lease", "/portal/payments", `/portal/payments/${p.ownPayment}`, `/receipts/${p.ownPayment}`, "/portal/pay", "/portal/repairs", "/portal/repairs/new", "/portal/messages", "/portal/notifications", "/portal/account"];
}

const publicRoutes = ["/", "/login", "/register", "/forgot-password"];

const shotName = (path: string) => path.replace(/^\//, "").replace(/[/?=&]+/g, "_").replace(/[0-9a-z]{20,}/gi, "id") || "home";

async function check(page: import("@playwright/test").Page, path: string, project: string, prefix = "") {
  const { ms } = await openHealthy(page, path);
  timings[path] = ms;
  mkdirSync(`test-results/screens/${project}`, { recursive: true });
  await page.screenshot({ path: `test-results/screens/${project}/${prefix}${shotName(path)}.png`, fullPage: true });
}

test.afterAll(({}, info) => {
  mkdirSync("test-results", { recursive: true });
  writeFileSync(`test-results/timings-${info.project.name}.json`, JSON.stringify(timings, null, 2));
});

test.describe("staff screens (owner)", () => {
  test.use(as("owner"));
  test("every staff screen opens and fits", async ({ page }, info) => {
    test.setTimeout(240_000);
    for (const path of staffRoutes()) await check(page, path, info.project.name);
  });

  test("desktop uses the sidebar layout, phones use the bottom bar", async ({ page }, info) => {
    await page.goto("/dashboard");
    const sidebar = page.locator("aside").first();
    if (info.project.name === "desktop") {
      await expect(sidebar).toBeVisible();
      // Content spreads across the screen rather than a phone-width column.
      const width = await sidebar.evaluate((a) => (a.nextElementSibling as HTMLElement).getBoundingClientRect().width);
      expect(width).toBeGreaterThan(900);
    } else {
      await expect(sidebar).toBeHidden();
      await expect(page.locator('nav[aria-label="Main"].fixed')).toBeVisible();
    }
  });
});

test.describe("tenant portal screens", () => {
  test.use(as("tenant"));
  test("every portal screen opens and fits", async ({ page }, info) => {
    test.setTimeout(120_000);
    for (const path of portalRoutes()) await check(page, path, info.project.name, path.startsWith("/portal") ? "" : "portal-");
  });
});

test.describe("public screens", () => {
  test("sign-in and sign-up screens open and fit", async ({ page }, info) => {
    for (const path of publicRoutes) await check(page, path, info.project.name);
  });
});

test.describe("pages stay quick", () => {
  test.use(as("owner"));
  test("main screens answer within the time budget", async ({ page }) => {
    // Budget for a local production build with a local database. The live
    // site adds network time to Supabase; see docs/TESTING.md.
    const budget = Number(process.env.E2E_PAGE_BUDGET_MS ?? 3000);
    for (const path of ["/dashboard", "/properties", "/tenants", "/leases", "/payments", "/reports", "/maintenance", "/expenses"]) {
      await page.goto(path); // warm
      const { ms } = await openHealthy(page, path);
      expect(ms, `${path} took ${ms}ms`).toBeLessThan(budget);
    }
  });
});
