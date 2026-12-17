import { ACCOUNTS, stateFile } from "./global-setup";
import { as, expect, ids, test } from "./support";

/**
 * Micro-interactions: the show/hide password eye, live password feedback,
 * one-shot confirmations, the unsaved-changes guard, toasts and copy buttons.
 */

test.describe("password fields", () => {
  test("sign in: the eye shows and hides the password, by mouse and keyboard", async ({ page }) => {
    await page.goto("/login");
    const pw = page.locator('input[name="password"]');
    await pw.fill("Demo2026!");
    await expect(pw).toHaveAttribute("type", "password");
    await expect(pw).toHaveAccessibleName("Password"); // the eye doesn't leak into the field's name

    const eye = page.getByRole("button", { name: "Show password" });
    await expect(eye).toHaveAttribute("aria-pressed", "false");
    await eye.click();
    await expect(pw).toHaveAttribute("type", "text");
    await expect(pw).toHaveValue("Demo2026!");
    const hide = page.getByRole("button", { name: "Hide password" });
    await expect(hide).toHaveAttribute("aria-pressed", "true");

    await hide.focus();
    await page.keyboard.press("Enter");
    await expect(pw).toHaveAttribute("type", "password");
    await page.keyboard.press("Space");
    await expect(pw).toHaveAttribute("type", "text");

    // Sending the form hides it again, and signing in still works.
    await page.locator('input[name="email"]').fill(ACCOUNTS.owner.email);
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL("**/dashboard**");
  });

  test("sign up: live checklist, strength and the eye on the new password", async ({ page }) => {
    await page.goto("/register");
    const pw = page.locator('input[name="password"]');
    const meter = page.getByTestId("password-meter");
    await pw.fill("abc");
    await expect(meter).toContainText("Too weak");
    await expect(meter).toContainText("8+ characters (needed)");
    await pw.fill("Kigali-Heights-2026");
    await expect(meter).toContainText("Strong");
    await expect(meter).toContainText("8+ characters (done)");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(pw).toHaveAttribute("type", "text");
  });

  test("every password field on the site has an eye", async ({ browser }) => {
    const pages: [string | null, string, number][] = [
      [null, "/login", 1],
      [null, "/register", 1],
      ["owner", "/settings/security", 3],
      ["tenant", "/portal/account", 3],
    ];
    for (const [account, path, count] of pages) {
      const ctx = await browser.newContext(account ? { storageState: stateFile(account as "owner" | "tenant") } : {});
      const page = await ctx.newPage();
      await page.goto(path);
      const fields = page.locator('input[type="password"]');
      await expect(fields, path).toHaveCount(count);
      for (let i = 0; i < count; i++) {
        const id = await fields.nth(i).getAttribute("id");
        await expect(page.locator(`button[aria-controls="${id}"]`), `${path} field ${i}`).toHaveAccessibleName("Show password");
      }
      await ctx.close();
    }
  });
});

test.describe("signed in as the owner", () => {
  test.use(as("owner"));

  test("change password: confirm field says when the two match", async ({ page }) => {
    await page.goto("/settings/security");
    await page.locator('input[name="newPassword"]').fill("NewPass2027");
    await page.locator('input[name="confirm"]').fill("NewPass2");
    await expect(page.getByText("Passwords match")).toHaveCount(0);
    await page.locator('input[name="confirm"]').fill("NewPass2xx");
    await expect(page.getByText("Passwords don't match yet")).toBeVisible();
    await page.locator('input[name="confirm"]').fill("NewPass2027");
    await expect(page.getByText("Passwords match")).toBeVisible();
  });

  test("a confirmation shows once, then its flag leaves the address bar", async ({ page }) => {
    await page.goto(`/payments/${ids().sample.payment}?recorded=1`);
    await expect(page.getByRole("status").filter({ hasText: "Payment saved" }).first()).toBeVisible();
    await expect.poll(() => new URL(page.url()).search).toBe("");
    await page.getByRole("button", { name: "Dismiss" }).first().click();
    await expect(page.getByText("Payment saved")).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("Payment saved")).toHaveCount(0);
  });

  test("leaving a half-filled form asks first", async ({ page }) => {
    await page.goto("/properties/new");
    await page.locator('input[name="name"]').fill("Half typed property");
    const away = page.locator('a[href="/dashboard"]:visible').first();

    let asked = 0;
    page.once("dialog", (d) => { asked++; expect(d.message()).toContain("unsaved changes"); void d.dismiss(); });
    await away.click();
    await expect.poll(() => asked).toBe(1);
    expect(new URL(page.url()).pathname).toBe("/properties/new");
    await expect(page.locator('input[name="name"]')).toHaveValue("Half typed property");

    page.once("dialog", (d) => void d.accept());
    await away.click();
    await page.waitForURL("**/dashboard");
  });

  test("an untouched form never asks", async ({ page }) => {
    await page.goto("/properties/new");
    page.on("dialog", () => { throw new Error("should not ask"); });
    await page.locator('a[href="/dashboard"]:visible').first().click();
    await page.waitForURL("**/dashboard");
  });

  test("saving settings confirms with a toast; tenants can copy the details", async ({ page, browser }) => {
    await page.goto("/settings/payments");
    await page.locator('input[name="momoNumber"]').fill("0788123456");
    await page.locator('input[name="bankAccountNumber"]').fill("100-200-300");
    await page.getByRole("button", { name: "Save Payment Details" }).click();
    await expect(page.getByRole("list", { name: "Notifications" })).toContainText("Payment details saved");

    const tenant = await browser.newContext({ storageState: stateFile("tenant") });
    await tenant.grantPermissions(["clipboard-read", "clipboard-write"]);
    const tp = await tenant.newPage();
    await tp.goto("/portal/pay");
    await tp.getByRole("button", { name: "Copy account number" }).first().click();
    await expect(tp.getByRole("list", { name: "Notifications" })).toContainText("Account number copied");
    expect(await tp.evaluate(() => navigator.clipboard.readText())).toBe("100-200-300");
    await tenant.close();
  });
});

test.describe("motion preferences", () => {
  test.use({ ...as("owner"), colorScheme: "light", reducedMotion: "reduce" });
  test("reduced motion turns animations off", async ({ page }) => {
    await page.goto(`/payments/${ids().sample.payment}?verified=1`);
    const tick = page.locator(".tick-ring").first();
    await expect(tick).toBeVisible();
    const duration = await tick.evaluate((el) => getComputedStyle(el).animationDuration);
    expect(parseFloat(duration)).toBeLessThan(0.01);
  });
});
