import { db } from "../db/client";
import { audit } from "../audit";
import { DomainError } from "../auth/context";
import { hashPassword } from "../auth/password";
import { invalidateUserSessions } from "../auth/session";
import { generateToken, hashToken } from "../auth/tokens";
import { normalizeEmail } from "./auth";

/**
 * Who is a platform super admin is decided only here, from the command line
 * (scripts/platform-admin.ts), by someone who already holds the database
 * credentials. The app has no screen or API that grants it, so nobody can
 * promote themselves through the web, and no admin password lives in the code.
 */
const SETUP_TTL_MS = 24 * 60 * 60 * 1000;

export async function grantPlatformAdmin(emailInput: string, fullName?: string | null) {
  const email = normalizeEmail(emailInput);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new DomainError("Give a valid email address.");
  const existing = await db.user.findUnique({ where: { email } });
  if (existing?.suspendedAt) throw new DomainError(`${email} is suspended. Reactivate the account before making it a platform admin.`);
  if (existing?.isPlatformAdmin) return { userId: existing.id, created: false, already: true, setupToken: null as string | null };

  return db.$transaction(async (tx) => {
    let userId = existing?.id;
    let setupToken: string | null = null;
    if (!existing) {
      // A brand-new account gets an unusable random password and a one-time
      // link to choose its own, so no password is ever typed into a terminal.
      const user = await tx.user.create({
        data: { email, fullName: fullName?.trim() || email.split("@")[0], passwordHash: await hashPassword(generateToken()), isPlatformAdmin: true },
      });
      userId = user.id;
      setupToken = generateToken();
      await tx.authToken.create({ data: { userId, type: "PASSWORD_RESET", tokenHash: hashToken(setupToken), expiresAt: new Date(Date.now() + SETUP_TTL_MS) } });
    } else {
      await tx.user.update({ where: { id: existing.id }, data: { isPlatformAdmin: true } });
    }
    await audit(tx, null, { organizationId: null, actorId: null, action: "platform.admin.grant", entityType: "User", entityId: userId, after: { name: existing?.fullName ?? fullName ?? email, email, via: "command line" } });
    return { userId: userId!, created: !existing, already: false, setupToken };
  }, { maxWait: 10_000, timeout: 30_000 });
}

export async function revokePlatformAdmin(emailInput: string) {
  const email = normalizeEmail(emailInput);
  const user = await db.user.findUnique({ where: { email } });
  if (!user?.isPlatformAdmin) throw new DomainError(`${email} is not a platform admin.`);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { isPlatformAdmin: false } });
    await audit(tx, null, { organizationId: null, actorId: null, action: "platform.admin.revoke", entityType: "User", entityId: user.id, after: { name: user.fullName, email, via: "command line" } });
  });
  // Their open console sessions end now.
  await invalidateUserSessions(db, user.id);
  return { userId: user.id };
}

export function listPlatformAdmins() {
  return db.user.findMany({ where: { isPlatformAdmin: true }, orderBy: { createdAt: "asc" }, select: { email: true, fullName: true, lastLoginAt: true, suspendedAt: true } });
}
