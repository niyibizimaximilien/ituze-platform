import { describe, expect, it } from "vitest";
import { checkDeployConfig } from "@/server/deploy-config";

const prod = { NODE_ENV: "production", DATABASE_URL: "postgres://x", APP_URL: "https://ituze.rw", SECURE_COOKIES: "true", MAIL_PROVIDER: "brevo", BREVO_API_KEY: "k", MAIL_FROM: "a@b.rw" } as NodeJS.ProcessEnv;

describe("deployment settings check", () => {
  it("passes a complete production setup", () => {
    expect(checkDeployConfig(prod)).toEqual([]);
  });

  it("flags localhost links, insecure cookies and missing storage on Vercel", () => {
    const keys = (env: NodeJS.ProcessEnv) => checkDeployConfig(env).map((i) => i.setting);
    expect(keys({ ...prod, APP_URL: "http://localhost:3000" })).toContain("APP_URL");
    expect(keys({ ...prod, SECURE_COOKIES: "false" })).toContain("SECURE_COOKIES");
    expect(keys({ ...prod, VERCEL: "1" })).toContain("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
    expect(keys({ ...prod, VERCEL: "1", SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k" })).toEqual([]);
  });

  it("flags a mail provider without its key, and never echoes values", () => {
    const issues = checkDeployConfig({ ...prod, BREVO_API_KEY: "", DATABASE_URL: "postgres://secret-password@host" });
    expect(issues.map((i) => i.setting)).toEqual(["BREVO_API_KEY"]);
    expect(JSON.stringify(issues)).not.toContain("secret-password");
  });

  it("only warns when no email service is set up", () => {
    const issues = checkDeployConfig({ ...prod, MAIL_PROVIDER: "" });
    expect(issues).toHaveLength(1);
    expect(issues[0].severity).toBe("warning");
  });
});
