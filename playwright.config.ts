import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests: a real browser against the built app and a seeded database.
 *
 *   E2E_DATABASE_URL=postgresql://.../ituze_e2e npm run test:e2e
 *
 * The database is wiped and re-seeded first, so it must be a throwaway one:
 * global setup refuses any database whose name doesn't contain "test" or "e2e".
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);
const DB = process.env.E2E_DATABASE_URL ?? "postgresql://ituze:ituze@localhost:5432/ituze_e2e";
export const BASE_URL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

const phone = { ...devices["iPhone 13"], browserName: "chromium" as const, defaultBrowserType: "chromium" as const };
const desktop = { viewport: { width: 1440, height: 900 } };

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  globalTeardown: "./tests/e2e/global-teardown.ts",
  fullyParallel: false,
  workers: 2,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: { baseURL: BASE_URL, trace: "off", screenshot: "only-on-failure" },
  projects: [
    { name: "desktop", use: desktop },
    { name: "phone", use: phone },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npx next start -p ${PORT}`,
        url: `${BASE_URL}/login`,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: { DATABASE_URL: DB, APP_URL: BASE_URL, SECURE_COOKIES: "false", MAIL_PROVIDER: "" },
      },
});
