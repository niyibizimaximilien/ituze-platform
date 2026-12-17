import { as, expect, expectRefused, ids, test } from "./support";

/**
 * Security checks through the real app: who can open what. These complement
 * the service-level permission tests in tests/integration.
 */

test.describe("signed-out visitors", () => {
  test("are sent to sign in from every private area", async ({ page }) => {
    const s = ids().sample;
    for (const path of ["/dashboard", "/tenants", `/tenants/${s.tenant}`, `/payments/${s.payment}`, `/receipts/${s.payment}`, "/reports/export?format=xlsx", "/payments/export", "/portal", "/settings"]) {
      await page.goto(path);
      expect(new URL(page.url()).pathname, path).toBe("/login");
    }
  });

  test("cannot fetch stored files", async ({ request }) => {
    const res = await request.get(`/files/${ids().sample.organizationId}/anything.jpg`, { maxRedirects: 0 });
    expect([302, 307, 404]).toContain(res.status());
  });
});

test.describe("another organization's records", () => {
  test.use(as("owner"));
  test("never open for the sample owner, and never leak their names", async ({ page }) => {
    const r = ids().rival;
    const secret = /Rival Towers|Secret Rival Tenant|Rival boiler|Rival security|Rival private message/;
    for (const path of [
      `/properties/${r.property}`, `/properties/${r.property}/edit`, `/units/${r.unit}`, `/units/${r.unit}/edit`,
      `/tenants/${r.tenant}`, `/tenants/${r.tenant}/edit`, `/arrears/${r.tenant}`,
      `/leases/${r.lease}`, `/leases/${r.lease}/edit`, `/leases/${r.lease}/renew`,
      `/payments/${r.payment}`, `/receipts/${r.receipt}`, `/maintenance/${r.repair}`, `/expenses/${r.expense}`, `/expenses/${r.expense}/edit`,
      `/messages/${r.conversation}`, `/team/${r.member}`, `/team/roles/${r.role}`,
    ]) {
      await expectRefused(page, path, secret);
    }
    // Forms prefilled from a link ignore ids from another organization.
    for (const path of [`/leases/new?tenant=${r.tenant}&unit=${r.unit}`, `/payments/new?lease=${r.lease}`, `/maintenance/new?unit=${r.unit}`, `/expenses/new?property=${r.property}`]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await expect(page.locator("body")).not.toContainText(secret);
    }
  });

  test("don't appear in search or lists", async ({ page }) => {
    for (const path of ["/search?q=Rival", "/tenants?q=Secret", "/properties", "/payments/history", "/expenses", "/maintenance"]) {
      await page.goto(path);
      await expect(page.locator("body")).not.toContainText(/Rival Towers|Secret Rival Tenant|Rival boiler|Rival security/);
    }
  });

  test("files under another organization's folder are refused", async ({ request }) => {
    const res = await request.get(`/files/${ids().rival.organizationId}/photo.jpg`);
    expect(res.status()).toBe(404);
    const traversal = await request.get(`/files/${ids().sample.organizationId}/..%2F..%2Fetc/passwd`);
    expect(traversal.status()).toBe(404);
  });
});

test.describe("role limits", () => {
  test.describe("technician", () => {
    test.use(as("technician"));
    test("only reaches maintenance, not money, people or settings", async ({ page, request }) => {
      const s = ids().sample;
      for (const path of ["/payments", `/payments/${s.payment}`, "/payments/new", "/reports", "/team", "/team/roles", "/leases/new", "/properties/new", "/tenants/new"]) {
        await expectRefused(page, path);
      }
      for (const path of ["/reports/export?format=xlsx", "/payments/export"]) {
        const res = await request.get(path, { maxRedirects: 0 });
        expect(res.headers()["content-type"] ?? "", path).not.toMatch(/spreadsheet|csv|pdf/);
      }
    });
  });

  test.describe("finance", () => {
    test.use(as("finance"));
    test("can't manage the team, roles or the organization", async ({ page }) => {
      for (const path of ["/team/invite", "/team/roles/new", "/properties/new"]) await expectRefused(page, path);
      // Organization and payment settings are shown read-only.
      for (const path of ["/settings/organization", "/settings/payments"]) {
        await page.goto(path);
        await expect(page.getByText("Only an admin can change these.")).toBeVisible();
      }
    });
  });

  test.describe("property manager", () => {
    test.use(as("manager"));
    test("can't change roles", async ({ page }) => {
      await expectRefused(page, "/team/roles/new");
    });
  });
});

test.describe("tenant accounts", () => {
  test.use(as("tenant"));
  test("are kept out of every staff page", async ({ page }) => {
    const s = ids().sample;
    for (const path of ["/dashboard", "/tenants", `/tenants/${s.tenant}`, "/payments", "/reports", "/team", "/settings", "/expenses", "/maintenance"]) {
      await page.goto(path);
      expect(new URL(page.url()).pathname, path).toMatch(/^\/(portal|no-access|login)/);
    }
  });

  test("only see their own payments, receipts and repairs", async ({ page, request }) => {
    const p = ids().sample.portal;
    await expectRefused(page, `/portal/payments/${p.otherPayment}`);
    await expectRefused(page, `/receipts/${p.otherPayment}`);
    if (p.otherRepair) await expectRefused(page, `/portal/repairs/${p.otherRepair}`);
    for (const path of ["/reports/export?format=xlsx", "/payments/export"]) {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.headers()["content-type"] ?? "", path).not.toMatch(/spreadsheet|csv|pdf/);
    }
  });
});

test.describe("HTTP hardening", () => {
  test("security headers are sent on every page", async ({ request }) => {
    for (const path of ["/login", "/dashboard"]) {
      const h = (await request.get(path, { maxRedirects: 0 })).headers();
      expect(h["x-frame-options"]).toBe("DENY");
      expect(h["x-content-type-options"]).toBe("nosniff");
      expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
      expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
      expect(h["x-powered-by"]).toBeUndefined();
    }
  });

  test("the session cookie can't be read by scripts or sent cross-site", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: "tests/e2e/.auth/owner.json" });
    const cookie = (await ctx.cookies()).find((c) => c.name === "ituze_session")!;
    expect(cookie.httpOnly).toBe(true);
    expect(["Lax", "Strict"]).toContain(cookie.sameSite);
    await ctx.close();
  });

  test("a forged session cookie gets nothing", async ({ browser }) => {
    const ctx = await browser.newContext();
    await ctx.addCookies([{ name: "ituze_session", value: "forged-token-value-0123456789abcdef", url: test.info().project.use.baseURL! }]);
    const page = await ctx.newPage();
    await page.goto("/dashboard");
    expect(new URL(page.url()).pathname).toMatch(/^\/(login|no-access)/);
    await expect(page.locator("body")).not.toContainText("Fiston");
    await ctx.close();
  });

  test("sign-in errors don't reveal whether an account exists", async ({ page }) => {
    const message = async (email: string) => {
      await page.goto("/login");
      await page.getByLabel("Email or phone").fill(email);
      await page.getByLabel("Password", { exact: true }).fill("wrong-password-1");
      await page.getByRole("button", { name: "Sign In" }).click();
      return page.getByText(/Incorrect|locked/).first().innerText();
    };
    // A throwaway address for the real-account case would lock the sample owner, so use the rival owner
    // only once and an address that doesn't exist.
    expect(await message("nobody-here@e2e.ituze.rw")).toBe(await message("rival@e2e.ituze.rw"));
  });
});

test.describe("health check", () => {
  test("reports the database without exposing data or setting values", async ({ request }) => {
    const res = await request.get("/api/health");
    const body = await res.json();
    expect(body.database).toBe("ok");
    expect(body.migrationsApplied).toBeGreaterThan(0);
    expect(JSON.stringify(body)).not.toMatch(/postgres|password|ituze:ituze|@/i);
  });
});
