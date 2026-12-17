import { db } from "../db/client";
import { audit } from "../audit";
import { DomainError, type ActorContext } from "../auth/context";
import { hashPassword, passwordProblem, verifyPassword } from "../auth/password";
import { isPermissionKey, type PermissionKey } from "../auth/permissions";
import { invalidateUserSessions } from "../auth/session";
import { generateToken, hashToken } from "../auth/tokens";
import { bootstrapOrganization } from "./organization";
import { normalisePhone } from "@/lib/phone";
import { notifyPermission } from "./notifications";

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour
const VERIFY_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
// Generous limits: the database may be in another region (e.g. Supabase eu-west-3).
const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 };

// Used so a login for an unknown email costs the same time as a real one.
let dummyHash: Promise<string> | null = null;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

/** Create an owner account together with a new organization. */
export async function registerOwner(input: {
  fullName: string;
  email: string;
  phone?: string | null;
  password: string;
  organizationName: string;
}) {
  const email = normalizeEmail(input.email);
  const problem = passwordProblem(input.password);
  if (problem) throw new DomainError(problem, "password");
  if (await db.user.findUnique({ where: { email } })) {
    throw new DomainError("An account with this email already exists. Try signing in.", "email");
  }
  const passwordHash = await hashPassword(input.password);

  return db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { email, fullName: input.fullName.trim(), phone: input.phone?.trim() || null, passwordHash },
    });
    const org = await tx.organization.create({ data: { name: input.organizationName.trim(), email } });
    const roles = await bootstrapOrganization(tx, org.id);
    const membership = await tx.membership.create({
      data: { organizationId: org.id, userId: user.id, roleId: roles.owner, title: "Admin" },
    });
    await audit(tx, null, {
      organizationId: org.id,
      actorId: user.id,
      action: "org.create",
      entityType: "Organization",
      entityId: org.id,
      after: { name: org.name },
    });
    return { user, organization: org, membership };
  }, TX_OPTIONS);
}

/**
 * Staff sign in with their email. Tenants may also use their phone number:
 * it must match exactly one tenant portal account.
 */
async function findLoginUser(identifier: string) {
  if (identifier.includes("@")) return db.user.findUnique({ where: { email: normalizeEmail(identifier) } });
  const phone = normalisePhone(identifier);
  if (!phone) return null;
  const users = await db.user.findMany({ where: { phone, tenantProfile: { isNot: null } }, take: 2 });
  return users.length === 1 ? users[0] : null;
}

export type LoginResult =
  | { ok: true; userId: string; organizationId: string | null; isTenant: boolean; isPlatformAdmin: boolean }
  | { ok: false; reason: "invalid" | "locked" | "inactive" | "suspended" }
  /** Every organization this person belongs to is suspended by the platform. */
  | { ok: false; reason: "org_suspended"; organizationName: string; isTenant: boolean };

export async function authenticate(
  emailInput: string,
  password: string,
  meta: { ipAddress?: string | null; userAgent?: string | null } = {},
): Promise<LoginResult> {
  const user = await findLoginUser(emailInput);
  if (!user) {
    dummyHash ??= hashPassword("not-a-real-password-1");
    await verifyPassword(await dummyHash, password);
    return { ok: false, reason: "invalid" };
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) return { ok: false, reason: "locked" };

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    const failed = user.failedLogins + 1;
    const lock = failed >= MAX_FAILED_LOGINS;
    await db.user.update({
      where: { id: user.id },
      data: {
        failedLogins: lock ? 0 : failed,
        lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
      },
    });
    await audit(db, null, { actorId: user.id, action: lock ? "auth.locked" : "auth.login_failed", ...meta });
    return { ok: false, reason: lock ? "locked" : "invalid" };
  }
  // Account standing is only revealed to someone who knows the password.
  if (!user.isActive) return { ok: false, reason: "inactive" };
  if (user.suspendedAt) {
    await audit(db, { organizationId: "", userId: user.id, ...meta }, { organizationId: null, action: "auth.login_blocked", after: { why: "user_suspended" } });
    return { ok: false, reason: "suspended" };
  }

  const memberships = await db.membership.findMany({
    where: { userId: user.id, status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
    select: { organizationId: true, role: { select: { key: true } }, organization: { select: { name: true, status: true } } },
  });
  const membership = memberships.find((m) => m.organization.status === "ACTIVE") ?? null;
  if (!membership && memberships.length > 0 && !user.isPlatformAdmin) {
    const blocked = memberships[0];
    await audit(db, { organizationId: blocked.organizationId, userId: user.id, ...meta }, { action: "auth.login_blocked", after: { why: "organization_suspended" } });
    return { ok: false, reason: "org_suspended", organizationName: blocked.organization.name, isTenant: blocked.role.key === "tenant" };
  }
  await db.user.update({
    where: { id: user.id },
    data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  await audit(db, { organizationId: membership?.organizationId ?? "", userId: user.id, ...meta }, {
    organizationId: membership?.organizationId ?? null,
    action: "auth.login",
  });
  return {
    ok: true,
    userId: user.id,
    organizationId: membership?.organizationId ?? null,
    isTenant: membership?.role.key === "tenant",
    isPlatformAdmin: user.isPlatformAdmin,
  };
}

/** Load everything a request needs to authorise actions for this user in this organization. */
export async function buildActorContext(
  userId: string,
  organizationId: string,
  meta: { ipAddress?: string | null; userAgent?: string | null } = {},
): Promise<ActorContext | null> {
  const membership = await db.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    include: {
      role: { include: { permissions: true } },
      propertyAccess: { select: { propertyId: true } },
      organization: { select: { status: true } },
      user: { select: { suspendedAt: true } },
    },
  });
  if (!membership || membership.status !== "ACTIVE") return null;
  if (membership.organization.status !== "ACTIVE" || membership.user.suspendedAt) return null;
  const permissions = new Set<PermissionKey>(
    membership.role.permissions.map((p) => p.permissionKey).filter(isPermissionKey),
  );
  return {
    userId,
    organizationId,
    membershipId: membership.id,
    roleKey: membership.role.key,
    permissions,
    propertyIds: membership.allProperties ? null : membership.propertyAccess.map((a) => a.propertyId),
    ipAddress: meta.ipAddress ?? null,
    userAgent: meta.userAgent ?? null,
  };
}

/** Always resolves the same way whether or not the email exists. Returns a token only if one was issued. */
export async function requestPasswordReset(emailInput: string): Promise<{ token: string; userId: string } | null> {
  const user = await db.user.findUnique({ where: { email: normalizeEmail(emailInput) } });
  if (!user || !user.isActive) return null;
  const token = generateToken();
  await db.$transaction([
    db.authToken.updateMany({
      where: { userId: user.id, type: "PASSWORD_RESET", usedAt: null },
      data: { usedAt: new Date() },
    }),
    db.authToken.create({
      data: { userId: user.id, type: "PASSWORD_RESET", tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) },
    }),
  ]);
  return { token, userId: user.id };
}

export async function checkPasswordResetToken(token: string) {
  const row = await db.authToken.findUnique({ where: { tokenHash: hashToken(token) } });
  return !!row && row.type === "PASSWORD_RESET" && !row.usedAt && row.expiresAt > new Date();
}

export async function resetPassword(token: string, newPassword: string) {
  const problem = passwordProblem(newPassword);
  if (problem) throw new DomainError(problem, "password");
  const row = await db.authToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!row || row.type !== "PASSWORD_RESET" || row.usedAt || row.expiresAt <= new Date()) {
    throw new DomainError("This reset link is invalid or has expired. Request a new one.");
  }
  const passwordHash = await hashPassword(newPassword);
  await db.$transaction(async (tx) => {
    // Claim the token atomically so it can't be used twice.
    const claimed = await tx.authToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claimed.count !== 1) throw new DomainError("This reset link has already been used.");
    await tx.user.update({ where: { id: row.userId }, data: { passwordHash, failedLogins: 0, lockedUntil: null } });
    await audit(tx, null, { actorId: row.userId, action: "auth.password_reset" });
  }, TX_OPTIONS);
  await invalidateUserSessions(db, row.userId);
  return { userId: row.userId };
}

export async function changePassword(userId: string, current: string, next: string, keepSessionToken?: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(user.passwordHash, current))) {
    throw new DomainError("Your current password is incorrect.", "currentPassword");
  }
  const problem = passwordProblem(next);
  if (problem) throw new DomainError(problem, "newPassword");
  await db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next) } });
  await invalidateUserSessions(db, userId, keepSessionToken);
  await audit(db, null, { actorId: userId, action: "auth.password_change" });
}

export async function createEmailVerification(userId: string) {
  const token = generateToken();
  await db.authToken.create({
    data: { userId, type: "EMAIL_VERIFICATION", tokenHash: hashToken(token), expiresAt: new Date(Date.now() + VERIFY_TTL_MS) },
  });
  return token;
}

export async function verifyEmail(token: string) {
  const row = await db.authToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!row || row.type !== "EMAIL_VERIFICATION" || row.usedAt || row.expiresAt <= new Date()) {
    throw new DomainError("This verification link is invalid or has expired.");
  }
  await db.$transaction([
    db.authToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    db.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: new Date() } }),
  ]);
  return { userId: row.userId };
}

// ───────────── Invitations (owner/admin adds staff) ─────────────

export async function inviteMember(
  ctx: ActorContext,
  input: { email: string; fullName?: string; roleId: string; propertyIds?: string[] },
) {
  if (!ctx.permissions.has("team.manage")) throw new DomainError("You can't invite team members.");
  const email = normalizeEmail(input.email);
  const role = await db.role.findFirst({ where: { id: input.roleId, organizationId: ctx.organizationId } });
  if (!role) throw new DomainError("Choose a valid role.", "roleId");
  if (role.key === "owner" && ctx.roleKey !== "owner") throw new DomainError("Only an admin can invite another admin.");
  const existing = await db.membership.findFirst({
    where: { organizationId: ctx.organizationId, user: { email }, status: { not: "DEACTIVATED" } },
  });
  if (existing) throw new DomainError("This person is already on your team.", "email");
  const propertyIds = input.propertyIds?.length
    ? (await db.property.findMany({
        where: { organizationId: ctx.organizationId, id: { in: input.propertyIds } },
        select: { id: true },
      })).map((p) => p.id)
    : [];

  const token = generateToken();
  const invitation = await db.$transaction(async (tx) => {
    await tx.invitation.updateMany({
      where: { organizationId: ctx.organizationId, email, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    const inv = await tx.invitation.create({
      data: {
        organizationId: ctx.organizationId,
        email,
        fullName: input.fullName?.trim() || null,
        roleId: role.id,
        propertyIds,
        tokenHash: hashToken(token),
        invitedById: ctx.userId,
        expiresAt: new Date(Date.now() + INVITE_TTL_MS),
      },
    });
    await audit(tx, ctx, { action: "member.invite", entityType: "Invitation", entityId: inv.id, after: { email, role: role.key } });
    return inv;
  }, TX_OPTIONS);
  return { invitation, token };
}

export async function getInvitation(token: string) {
  const inv = await db.invitation.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { organization: { select: { name: true, status: true } }, role: { select: { name: true } } },
  });
  if (!inv || inv.acceptedAt || inv.revokedAt || inv.expiresAt <= new Date()) return null;
  // A suspended organization can't take on new people until the platform reactivates it.
  if (inv.organization.status !== "ACTIVE") return null;
  const existingUser = await db.user.findUnique({ where: { email: inv.email }, select: { id: true } });
  return { ...inv, hasAccount: !!existingUser };
}

/** Accept an invitation, creating the user account if needed. */
export async function acceptInvitation(token: string, input: { fullName?: string; password: string; phone?: string }) {
  const inv = await getInvitation(token);
  if (!inv) throw new DomainError("This invitation is invalid or has expired. Ask your admin for a new one.");

  let user = await db.user.findUnique({ where: { email: inv.email } });
  if (user) {
    if (!(await verifyPassword(user.passwordHash, input.password))) {
      throw new DomainError("Enter the password of your existing Ituze account.", "password");
    }
  } else {
    const problem = passwordProblem(input.password);
    if (problem) throw new DomainError(problem, "password");
    if (!input.fullName?.trim()) throw new DomainError("Enter your full name.", "fullName");
  }
  const passwordHash = user ? null : await hashPassword(input.password);

  return db.$transaction(async (tx) => {
    const claimed = await tx.invitation.updateMany({
      where: { id: inv.id, acceptedAt: null, revokedAt: null },
      data: { acceptedAt: new Date() },
    });
    if (claimed.count !== 1) throw new DomainError("This invitation has already been used.");
    user ??= await tx.user.create({
      data: {
        email: inv.email,
        fullName: input.fullName!.trim(),
        phone: input.phone?.trim() || null,
        passwordHash: passwordHash!,
        emailVerifiedAt: new Date(), // they proved the address by opening the invite
      },
    });
    const membership = await tx.membership.upsert({
      where: { organizationId_userId: { organizationId: inv.organizationId, userId: user.id } },
      create: {
        organizationId: inv.organizationId,
        userId: user.id,
        roleId: inv.roleId,
        title: inv.role.name,
        invitedById: inv.invitedById,
        allProperties: inv.propertyIds.length === 0,
        propertyAccess: { create: inv.propertyIds.map((propertyId) => ({ propertyId })) },
      },
      update: { status: "ACTIVE", roleId: inv.roleId, deactivatedAt: null },
    });
    await audit(tx, null, {
      organizationId: inv.organizationId,
      actorId: user.id,
      action: "member.join",
      entityType: "Membership",
      entityId: membership.id,
    });
    await notifyPermission(tx, { organizationId: inv.organizationId, userId: user.id }, "team.manage", { type: "team_joined", title: `${user.fullName} joined the team`, body: inv.role.name, link: `/team/${membership.id}`, entityType: "Membership", entityId: membership.id });
    return { userId: user.id, organizationId: inv.organizationId };
  }, TX_OPTIONS);
}
