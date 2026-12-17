import { expect, test } from "./support";

/**
 * The brief's definition of success, done by hand in a browser by a brand-new
 * owner: create an account, register a property, add a unit, register a
 * tenant on it (which creates the lease), record their rent, get a receipt,
 * log a repair and an expense, and see every figure land on the dashboard,
 * reports and exports. Runs on both a desktop and a phone.
 */
test("a new owner runs a rental from sign-up to receipt", async ({ page }, info) => {
  test.setTimeout(180_000);
  const stamp = `${info.project.name}-${Date.now()}`;
  const field = (name: string) => page.locator(`[name="${name}"]`).first();
  const settle = () => page.waitForLoadState("networkidle");

  // 1. Create an account
  await page.goto("/register");
  await field("fullName").fill("Journey Owner");
  await field("organizationName").fill(`Journey Estates ${stamp}`);
  await field("email").fill(`owner-${stamp}@e2e.ituze.rw`);
  await field("password").fill("Journey2026!");
  await page.getByRole("button", { name: /create|sign up|get started/i }).click();
  await page.waitForURL(/\/(dashboard|welcome|onboarding)/, { waitUntil: "commit" });
  await settle();

  // 2. Register a property
  await page.goto("/properties/new");
  await field("name").fill("Journey Heights");
  await field("address").fill("Kimihurura, Kigali");
  await page.getByRole("button", { name: /add property|save|create/i }).click();
  await page.waitForURL(/\/properties\/[a-z0-9]{20,}/, { waitUntil: "commit" });
  const propertyId = page.url().split("/properties/")[1].split(/[/?]/)[0];

  // 3. Add a unit
  await page.goto(`/units/new?property=${propertyId}`);
  await settle();
  await field("name").fill("J1");
  await field("rentAmount").fill("450000");
  await page.getByRole("button", { name: /add unit|save|create/i }).click();
  await page.waitForURL((u) => !u.pathname.endsWith("/units/new"), { waitUntil: "commit" });
  await settle();

  // 4. Register a tenant on that unit; this creates the lease and occupies the unit
  await page.goto("/tenants/new");
  await settle();
  await field("fullName").fill("Journey Tenant");
  await field("phone").fill("+250788123987");
  await field("unitId").selectOption({ label: /J1/ } as never).catch(async () => {
    const value = await page.locator('[name="unitId"] option', { hasText: "J1" }).first().getAttribute("value");
    await field("unitId").selectOption(value!);
  });
  if (await field("rentAmount").isVisible()) {
    const current = await field("rentAmount").inputValue();
    if (!current) await field("rentAmount").fill("450000");
  }
  await page.getByRole("button", { name: /add tenant|save|create/i }).click();
  await page.waitForURL(/\/tenants\/[a-z0-9]{20,}/, { waitUntil: "commit" });
  await settle();
  await expect(page.locator("body")).toContainText("Journey Tenant");

  // The unit is now occupied and the lease is active
  await page.goto("/leases");
  await settle();
  const leaseLink = page.locator('a[href^="/leases/c"]', { hasText: "Journey Tenant" }).first();
  const leaseHref = (await leaseLink.getAttribute("href"))!;
  const leaseId = leaseHref.split("/leases/")[1].split(/[/?]/)[0];
  await page.goto(`/leases/${leaseId}`);
  await expect(page.locator("body")).toContainText(/Active/i);
  await expect(page.locator("body")).toContainText("450,000");

  // 5. Record the first month's rent (an owner verifies at once)
  await page.goto(`/payments/new?lease=${leaseId}`);
  await settle();
  await field("amount").fill("450000");
  await field("method").selectOption("CASH");
  await page.getByRole("button", { name: /record|save|confirm/i }).last().click();
  await page.waitForURL(/\/payments\/[a-z0-9]{20,}/, { waitUntil: "commit" });
  await settle();
  const paymentId = page.url().split("/payments/")[1].split(/[/?]/)[0];
  await expect(page.locator("body")).toContainText(/Completed|Verified|Paid/i);

  // 6. The receipt exists and shows the amount
  await page.goto(`/receipts/${paymentId}`);
  await expect(page.locator("body")).toContainText(/RCPT-\d{6}/);
  await expect(page.locator("body")).toContainText("450,000");

  // 7. Log a repair and an expense
  await page.goto(`/maintenance/new?property=${propertyId}`);
  await settle();
  await field("title").fill("Kitchen tap leaking");
  const category = page.locator('[name="category"]');
  if ((await category.evaluate((e) => e.tagName)) === "SELECT") await category.selectOption({ index: 1 });
  else await category.fill("plumbing");
  await page.getByRole("button", { name: /log|submit|create|save/i }).last().click();
  await page.waitForURL(/\/maintenance\/[a-z0-9]{20,}/, { waitUntil: "commit" });
  await settle();
  await expect(page.locator("body")).toContainText("Kitchen tap leaking");

  await page.goto(`/expenses/new?property=${propertyId}`);
  await settle();
  await field("title").fill("Night guard");
  await page.locator('[name="categoryId"]').selectOption({ index: 1 });
  await field("amount").fill("80000");
  await page.getByRole("button", { name: /add expense|save|record/i }).last().click();
  await page.waitForURL(/\/expenses\/[a-z0-9]{20,}/, { waitUntil: "commit" });
  await settle();
  await expect(page.locator("body")).toContainText("80,000");

  // 8. Every figure lands where the owner looks
  await page.goto("/dashboard");
  await settle();
  await expect(page.locator("body")).toContainText("450,000");
  await page.goto("/reports");
  await settle();
  await expect(page.locator("body")).toContainText("450,000");
  await expect(page.locator("body")).toContainText("80,000");
  await page.goto("/search?q=Journey");
  await settle();
  await expect(page.locator("body")).toContainText("Journey Tenant");

  // 9. Exports download real files
  const xlsx = await page.request.get("/reports/export?format=xlsx");
  expect(xlsx.status()).toBe(200);
  expect(xlsx.headers()["content-type"]).toContain("spreadsheet");
  const pdf = await page.request.get("/reports/export?format=pdf");
  expect(pdf.status()).toBe(200);
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");
  const csv = await page.request.get("/payments/export");
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain("Journey Tenant");

  // 10. The same rent can't be recorded twice by mistake (same MoMo transaction)
  await page.goto(`/payments/new?lease=${leaseId}`);
  await settle();
  await field("amount").fill("100000");
  await field("method").selectOption("MTN_MOMO");
  await field("transactionRef").fill(`MP${Date.now()}`);
  const ref = await field("transactionRef").inputValue();
  await page.getByRole("button", { name: /record|save|confirm/i }).last().click();
  await page.waitForURL(/\/payments\/[a-z0-9]{20,}/, { waitUntil: "commit" });
  await page.goto(`/payments/new?lease=${leaseId}`);
  await settle();
  await field("amount").fill("100000");
  await field("method").selectOption("MTN_MOMO");
  await field("transactionRef").fill(ref);
  await page.getByRole("button", { name: /record|save|confirm/i }).last().click();
  await expect(page.locator("body")).toContainText(/already|duplicate/i);
});
