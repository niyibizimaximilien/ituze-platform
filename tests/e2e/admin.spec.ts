import { as, expect, expectRefused, ids, openHealthy, test } from "./support";

/**
 * The platform console (super admin): every screen opens and fits on a phone
 * and a desktop, nobody else can reach it, and suspending an organization
 * really locks its people out with a clear message until it is reactivated.
 */
test.describe("console screens (platform admin)", () => {
  test.use(as("admin"));

  test("every console screen opens and fits", async ({ page }) => {
    const rival = ids().rival;
    const owner = await (async () => {
      await page.goto(`/admin/organizations/${rival.organizationId}`);
      const href = await page.getByRole("link", { name: "Rival Owner" }).first().getAttribute("href");
      return href!;
    })();
    for (const path of ["/admin", "/admin/organizations", "/admin/organizations?filter=sample", `/admin/organizations/${rival.organizationId}`, "/admin/users", "/admin/users?filter=admins", owner, "/admin/audit"]) {
      await openHealthy(page, path);
    }
  });

  test("the overview counts real organizations only", async ({ page }) => {
    await openHealthy(page, "/admin");
    await expect(page.getByText(/sample organization.? left out/).filter({ visible: true }).first()).toBeVisible();
  });
});

test.describe("the console is closed to everyone else", () => {
  test.use(as("owner"));
  test("an organization owner gets the not-found page", async ({ page }) => {
    await expectRefused(page, "/admin", /Platform overview/);
    await expectRefused(page, `/admin/organizations/${ids().rival.organizationId}`, /Rival Estates/);
    await expectRefused(page, "/admin/audit");
  });
});

test.describe("suspending an organization", () => {
  test("locks its owner out with a clear message, and reactivating lets them back in", async ({ browser }, info) => {
    const email = `suspend-${info.project.name}-${Date.now()}@e2e.ituze.rw`;
    const org = `Breach Test ${info.project.name}`;

    // A new owner signs up.
    const ownerCtx = await browser.newContext({ ...info.project.use, storageState: undefined });
    const owner = await ownerCtx.newPage();
    await owner.goto("/register");
    await owner.getByLabel("Full Name").fill("Breach Owner");
    await owner.getByLabel("Company or Portfolio Name").fill(org);
    await owner.getByLabel("Email").fill(email);
    await owner.getByLabel("Password", { exact: true }).fill("Breach2026!");
    await owner.getByRole("button", { name: "Create Account" }).click();
    await owner.waitForURL(/\/dashboard/);

    // The platform admin suspends it with a reason.
    const adminCtx = await browser.newContext({ ...info.project.use, storageState: "tests/e2e/.auth/admin.json" });
    const admin = await adminCtx.newPage();
    await admin.goto(`/admin/organizations?q=${encodeURIComponent(org)}`);
    await admin.getByRole("link", { name: org }).filter({ visible: true }).first().click();
    await admin.getByText("Suspend organization", { exact: true }).filter({ visible: true }).first().click();
    await admin.getByLabel(/Reason/).filter({ visible: true }).fill("Did not sign the platform agreement");
    await admin.getByRole("button", { name: "Suspend organization" }).filter({ visible: true }).click();
    await expect(admin.getByText(/is suspended\. Its team and tenants were signed out/).first()).toBeVisible();

    // The owner's open session is gone, and signing in again explains why.
    await owner.goto("/dashboard");
    await expect(owner).toHaveURL(/\/login/);
    await owner.getByLabel("Email or phone").fill(email);
    await owner.getByLabel("Password", { exact: true }).fill("Breach2026!");
    await owner.getByRole("button", { name: "Sign In" }).click();
    await expect(owner.getByText(`${org}'s Ituze account has been suspended`)).toBeVisible();

    // The action is in the audit log with the reason.
    await admin.goto("/admin/audit");
    await expect(admin.getByText("Did not sign the platform agreement").filter({ visible: true }).first()).toBeVisible();

    // Reactivate: the owner can sign in again.
    await admin.goto(`/admin/organizations?q=${encodeURIComponent(org)}`);
    await admin.getByRole("link", { name: org }).filter({ visible: true }).first().click();
    await admin.getByRole("button", { name: "Reactivate organization" }).filter({ visible: true }).click();
    await expect(admin.getByText(/is active again/).first()).toBeVisible();
    await owner.goto("/login");
    await owner.getByLabel("Email or phone").fill(email);
    await owner.getByLabel("Password", { exact: true }).fill("Breach2026!");
    await owner.getByRole("button", { name: "Sign In" }).click();
    await owner.waitForURL(/\/dashboard/);

    await ownerCtx.close();
    await adminCtx.close();
  });
});
