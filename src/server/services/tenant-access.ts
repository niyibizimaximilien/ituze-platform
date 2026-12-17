import "server-only";
import { db } from "../db/client";
import { audit } from "../audit";
import { assertCan, DomainError, NotFoundError, type ActorContext } from "../auth/context";
import { hashPassword, passwordProblem } from "../auth/password";
import { invalidateUserSessions } from "../auth/session";
import { generateToken, hashToken } from "../auth/tokens";
import { appUrl, sendMail } from "../mail";
import { normalisePhone } from "@/lib/phone";
import { normalizeEmail } from "./auth";
import { notifyPermission } from "./notifications";
import { tenantScope } from "./tenants";

/**
 * Tenant portal accounts. A manager opens access from the tenant's profile:
 * that creates (or reuses) a login linked to the tenant record, with the
 * "tenant" role, and a one-time link to choose a password. The link goes by
 * email when the tenant has one, and the manager can also share it by
 * WhatsApp or SMS. Tenants without an email sign in with their phone number.
 */

const LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const TX = { maxWait: 10_000, timeout: 30_000 };
const PLACEHOLDER_DOMAIN = "@portal.ituze.invalid";

/** Internal login address for a tenant who signs in by phone; never shown or emailed. */
export function placeholderEmail(tenantId: string) {
  return `tenant-${tenantId}${PLACEHOLDER_DOMAIN}`;
}
export function isPlaceholderEmail(email: string | null | undefined) {
  return !!email?.endsWith(PLACEHOLDER_DOMAIN);
}

export type PortalStatus = "none" | "invited" | "active" | "revoked";

async function loadTenant(ctx: ActorContext, tenantId: string) {
  const t = await db.tenant.findFirst({
    where: { id: tenantId, organizationId: ctx.organizationId, ...tenantScope(ctx) },
    select: {
      id: true, fullName: true, email: true, phone: true, status: true, userId: true,
      user: { select: { id: true, email: true, lastLoginAt: true, memberships: { where: { organizationId: ctx.organizationId }, select: { id: true, status: true } } } },
    },
  });
  if (!t) throw new NotFoundError("Tenant not found.");
  return t;
}

function statusOf(t: Awaited<ReturnType<typeof loadTenant>>): PortalStatus {
  const m = t.user?.memberships[0];
  if (!m) return "none";
  return m.status === "ACTIVE" ? "active" : m.status === "INVITED" ? "invited" : "revoked";
}

/** What the tenant profile shows about portal access. */
export async function portalAccess(ctx: ActorContext, tenantId: string) {
  assertCan(ctx, "tenants.view");
  const t = await loadTenant(ctx, tenantId);
  const status = statusOf(t);
  const link = t.userId && status !== "revoked"
    ? await db.authToken.findFirst({ where: { userId: t.userId, type: "PASSWORD_RESET", usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, select: { expiresAt: true } })
    : null;
  return {
    status,
    signInWith: t.user && !isPlaceholderEmail(t.user.email) ? t.user.email : t.phone,
    lastLoginAt: t.user?.lastLoginAt ?? null,
    linkExpiresAt: link?.expiresAt ?? null,
    canInvite: t.status !== "BLOCKED",
  };
}

/**
 * Open portal access (or send a fresh set-password link to someone who
 * already has it). Returns the link so the manager can share it.
 */
export async function inviteTenant(ctx: ActorContext, tenantId: string) {
  assertCan(ctx, "tenants.manage");
  const t = await loadTenant(ctx, tenantId);
  if (t.status === "BLOCKED") throw new DomainError("This tenant is blocked. Change their status before giving portal access.");
  const phone = normalisePhone(t.phone);
  const realEmail = t.email ? normalizeEmail(t.email) : null;
  const role = await db.role.findFirst({ where: { organizationId: ctx.organizationId, key: "tenant" }, select: { id: true } });
  if (!role) throw new DomainError("The Tenant role is missing for this organization.");

  let userId = t.userId;
  if (!userId) {
    const loginEmail = realEmail ?? placeholderEmail(t.id);
    const taken = await db.user.findUnique({ where: { email: loginEmail }, select: { id: true } });
    if (taken) {
      throw new DomainError("An Ituze account already uses this tenant's email. Change the tenant's email, or leave it empty so they sign in with their phone.");
    }
    if (!realEmail) {
      if (!phone) throw new DomainError("Add a valid phone number or an email so the tenant can sign in.");
      const clash = await db.user.findFirst({ where: { phone, tenantProfile: { isNot: null } }, select: { id: true } });
      if (clash) throw new DomainError("Another tenant's portal account uses this phone number. Add an email for this tenant instead.");
    }
  }

  const token = generateToken();
  const expiresAt = new Date(Date.now() + LINK_TTL_MS);
  const result = await db.$transaction(async (tx) => {
    if (!userId) {
      const user = await tx.user.create({
        data: {
          email: realEmail ?? placeholderEmail(t.id),
          fullName: t.fullName,
          phone,
          // Unusable until the tenant chooses a password through the link.
          passwordHash: await hashPassword(generateToken()),
        },
      });
      userId = user.id;
      await tx.tenant.update({ where: { id: t.id }, data: { userId } });
    }
    const existing = await tx.membership.findUnique({ where: { organizationId_userId: { organizationId: ctx.organizationId, userId } }, select: { id: true, status: true } });
    if (existing && existing.status === "DEACTIVATED") {
      await tx.membership.update({ where: { id: existing.id }, data: { status: "INVITED", deactivatedAt: null, roleId: role.id } });
    } else if (!existing) {
      await tx.membership.create({ data: { organizationId: ctx.organizationId, userId, roleId: role.id, title: "Tenant", status: "INVITED", allProperties: false, invitedById: ctx.userId } });
    }
    await tx.authToken.updateMany({ where: { userId, type: "PASSWORD_RESET", usedAt: null }, data: { usedAt: new Date() } });
    await tx.authToken.create({ data: { userId, type: "PASSWORD_RESET", tokenHash: hashToken(token), expiresAt } });
    await audit(tx, ctx, { action: existing?.status === "ACTIVE" ? "portal.link" : "portal.invite", entityType: "Tenant", entityId: t.id, after: { userId } });
    return { active: existing?.status === "ACTIVE" };
  }, TX);

  const link = appUrl(`/join?token=${token}`);
  const org = await db.organization.findUnique({ where: { id: ctx.organizationId }, select: { name: true } });
  let emailed = false;
  if (realEmail) {
    const sent = await sendMail({
      to: realEmail,
      subject: result.active ? `Reset your ${org?.name ?? "Ituze"} tenant password` : `Your tenant account at ${org?.name ?? "Ituze"}`,
      text: `Muraho ${t.fullName},\n\n${org?.name ?? "Your landlord"} uses Ituze for rent, receipts and repairs. Open this link to choose your password:\n${link}\n\nYou can then sign in with ${realEmail}. The link expires in 7 days.`,
    });
    emailed = sent.delivered;
  }
  return { link, emailed, expiresAt, tenantName: t.fullName, phone: t.phone, orgName: org?.name ?? "Ituze", signInWith: realEmail ?? t.phone, resent: result.active };
}

/** Close portal access. The tenant record and history stay; access can be reopened later. */
export async function revokeTenantAccess(ctx: ActorContext, tenantId: string) {
  assertCan(ctx, "tenants.manage");
  const t = await loadTenant(ctx, tenantId);
  const m = t.user?.memberships[0];
  if (!t.userId || !m || m.status === "DEACTIVATED") throw new DomainError("This tenant has no portal access.");
  await db.$transaction(async (tx) => {
    await tx.membership.update({ where: { id: m.id }, data: { status: "DEACTIVATED", deactivatedAt: new Date() } });
    await tx.authToken.updateMany({ where: { userId: t.userId!, type: "PASSWORD_RESET", usedAt: null }, data: { usedAt: new Date() } });
    await audit(tx, ctx, { action: "portal.revoke", entityType: "Tenant", entityId: t.id });
  });
  await invalidateUserSessions(db, t.userId);
}

// ── The tenant's side of the link ──

async function findLink(token: string) {
  const row = await db.authToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!row || row.type !== "PASSWORD_RESET" || row.usedAt || row.expiresAt <= new Date()) return null;
  const tenant = await db.tenant.findFirst({
    where: { userId: row.userId },
    select: {
      id: true, fullName: true, organizationId: true, phone: true,
      organization: { select: { name: true, status: true } },
      user: { select: { email: true, memberships: { select: { id: true, organizationId: true, status: true, role: { select: { key: true } } } } } },
      leases: { orderBy: { startDate: "desc" }, take: 1, select: { unit: { select: { name: true } }, property: { select: { name: true } } } },
    },
  });
  const m = tenant?.user?.memberships.find((x) => x.organizationId === tenant.organizationId && x.role.key === "tenant");
  if (!tenant || !m || m.status === "DEACTIVATED") return null;
  return { row, tenant, membership: m };
}

/** Details for the "choose your password" page, or null when the link is no good. */
export async function getTenantLink(token: string) {
  const found = await findLink(token);
  if (!found) return null;
  const { tenant } = found;
  const email = tenant.user?.email ?? null;
  return {
    fullName: tenant.fullName,
    orgName: tenant.organization.name,
    signInWith: email && !isPlaceholderEmail(email) ? email : tenant.phone,
    place: tenant.leases[0] ? `${tenant.leases[0].unit.name} · ${tenant.leases[0].property.name}` : null,
  };
}

export async function acceptTenantLink(token: string, password: string) {
  const problem = passwordProblem(password);
  if (problem) throw new DomainError(problem, "password");
  const found = await findLink(token);
  if (!found) throw new DomainError("This link is invalid or has expired. Ask your property manager for a new one.");
  const { row, tenant, membership } = found;
  if (tenant.organization.status !== "ACTIVE") {
    throw new DomainError(`${tenant.organization.name}'s Ituze account is paused right now, so the tenant portal is closed. Your lease and payment records are safe. Please contact your landlord directly.`);
  }
  const passwordHash = await hashPassword(password);
  const joined = membership.status === "INVITED";
  await db.$transaction(async (tx) => {
    const claimed = await tx.authToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claimed.count !== 1) throw new DomainError("This link has already been used.");
    await tx.user.update({
      where: { id: row.userId },
      data: { passwordHash, failedLogins: 0, lockedUntil: null, ...(tenant.user?.email && !isPlaceholderEmail(tenant.user.email) ? { emailVerifiedAt: new Date() } : {}) },
    });
    await tx.membership.update({ where: { id: membership.id }, data: { status: "ACTIVE" } });
    await audit(tx, null, { organizationId: tenant.organizationId, actorId: row.userId, action: joined ? "portal.join" : "auth.password_reset", entityType: "Tenant", entityId: tenant.id });
    if (joined) {
      await notifyPermission(tx, { organizationId: tenant.organizationId, userId: row.userId }, "tenants.manage", {
        type: "tenant_joined", title: `${tenant.fullName} opened their tenant account`, body: "They can now see rent, receipts and repairs, and message you.", link: `/tenants/${tenant.id}`, entityType: "Tenant", entityId: tenant.id,
      });
    }
  }, TX);
  await invalidateUserSessions(db, row.userId);
  return { userId: row.userId, organizationId: tenant.organizationId };
}
