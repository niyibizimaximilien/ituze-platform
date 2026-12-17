/**
 * Manage platform super admins (the /admin console). Runs against DATABASE_URL,
 * so only someone who already holds the database credentials can use it.
 *
 *   npm run admin:grant  -- you@example.com ["Your Name"]
 *   npm run admin:revoke -- someone@example.com
 *   npm run admin:list
 *
 * Granting to a new email creates the account and prints a one-time link
 * (valid 24 hours) where that person chooses their own password. Nothing is
 * hard-coded and no password is ever passed on the command line.
 */
import "dotenv/config";
import { appUrl } from "../src/server/mail";
import { grantPlatformAdmin, listPlatformAdmins, revokePlatformAdmin } from "../src/server/services/platform-admins";

async function main() {
  const [command, email, ...nameParts] = process.argv.slice(2);
  if (command === "list") {
    const admins = await listPlatformAdmins();
    if (!admins.length) console.log("No platform admins yet. Add one with: npm run admin:grant -- you@example.com");
    for (const a of admins) console.log(`${a.email.padEnd(36)} ${a.fullName.padEnd(28)} last sign-in: ${a.lastLoginAt?.toISOString() ?? "never"}${a.suspendedAt ? "  (suspended)" : ""}`);
    return;
  }
  if (!email || (command !== "grant" && command !== "revoke")) {
    console.error("Usage: npm run admin:grant -- <email> [full name] | npm run admin:revoke -- <email> | npm run admin:list");
    process.exitCode = 1;
    return;
  }
  if (command === "revoke") {
    await revokePlatformAdmin(email);
    console.log(`${email} is no longer a platform admin. Their console sessions were ended.`);
    return;
  }
  const r = await grantPlatformAdmin(email, nameParts.join(" ") || null);
  if (r.already) console.log(`${email} is already a platform admin.`);
  else if (r.created) {
    console.log(`Created platform admin ${email}.`);
    console.log("Send them this one-time link to choose a password (valid 24 hours, keep it private):");
    console.log(appUrl(`/reset-password?token=${r.setupToken}`));
    console.log("After signing in they land on the console at /admin.");
  } else console.log(`${email} is now a platform admin. They will see the console at /admin next time they sign in.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => process.exit());
