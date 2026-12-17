/**
 * Deployment self-check: which settings a production server is missing.
 * Returns setting names and what goes wrong without them, never their values.
 * Shown by /api/health and `npm run deploy:check`.
 */
export type ConfigIssue = { setting: string; severity: "error" | "warning"; problem: string };

export function checkDeployConfig(env: NodeJS.ProcessEnv = process.env): ConfigIssue[] {
  const issues: ConfigIssue[] = [];
  const production = env.NODE_ENV === "production";
  const onVercel = !!env.VERCEL;
  const appUrl = env.APP_URL ?? "";

  if (!env.DATABASE_URL) issues.push({ setting: "DATABASE_URL", severity: "error", problem: "No database: nothing can load." });
  if (production) {
    if (!appUrl || /localhost|127\.0\.0\.1/.test(appUrl)) {
      issues.push({ setting: "APP_URL", severity: "error", problem: "Links in invitations, password resets and tenant account messages would point to localhost." });
    } else if (!appUrl.startsWith("https://")) {
      issues.push({ setting: "APP_URL", severity: "warning", problem: "The site address isn't https." });
    }
    if (appUrl.startsWith("https://") && env.SECURE_COOKIES !== "true") {
      issues.push({ setting: "SECURE_COOKIES", severity: "warning", problem: "Sign-in cookies aren't marked secure; set it to true on an https site." });
    }
  }
  if (onVercel && !(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY)) {
    issues.push({ setting: "SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY", severity: "error", problem: "Vercel can't keep uploaded files, so photos and receipts would be lost without Supabase Storage." });
  }
  const provider = env.MAIL_PROVIDER ?? "";
  if (provider === "brevo" && !env.BREVO_API_KEY) issues.push({ setting: "BREVO_API_KEY", severity: "error", problem: "MAIL_PROVIDER is brevo but there is no key, so no email can be sent." });
  if (provider === "resend" && !env.RESEND_API_KEY) issues.push({ setting: "RESEND_API_KEY", severity: "error", problem: "MAIL_PROVIDER is resend but there is no key, so no email can be sent." });
  if (provider && !env.MAIL_FROM) issues.push({ setting: "MAIL_FROM", severity: "error", problem: "Emails need a sender address." });
  if (provider && !["brevo", "resend"].includes(provider)) issues.push({ setting: "MAIL_PROVIDER", severity: "error", problem: `Unknown provider "${provider}"; use brevo or resend.` });
  if (production && !provider) {
    issues.push({ setting: "MAIL_PROVIDER", severity: "warning", problem: "No email service: invitation and reset links must be shared by WhatsApp, SMS or copy." });
  }
  return issues;
}
