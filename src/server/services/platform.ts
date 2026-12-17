import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db/client";
import { audit } from "../audit";
import { DomainError, ForbiddenError, NotFoundError } from "../auth/context";
import { addMonths, monthRange } from "@/lib/dates";

/**
 * The platform console (super admin). Sits above every organization: it reads
 * across all of them and can suspend or reactivate an organization or a person.
 * Every service here takes the admin who is acting, re-checks that they are a
 * platform admin in the database (a page or action check alone is not enough),
 * and writes an audit entry for each change.
 */
export type PlatformActor = { userId: string; ipAddress?: string | null; userAgent?: string | null };

/** Every action the console writes. The audit page reads exactly these (indexed by action). */
export const PLATFORM_ACTIONS = [
  "platform.org.suspend",
  "platform.org.reactivate",
  "platform.user.suspend",
  "platform.user.reactivate",
  "platform.admin.grant",
  "platform.admin.revoke",
] as const;
export type PlatformAction = (typeof PLATFORM_ACTIONS)[number];

const TX = { maxWait: 10_000, timeout: 30_000 };
const PAGE_SIZE = 25;

async function assertPlatformAdmin(actor: PlatformActor) {
  const u = await db.user.findUnique({ where: { id: actor.userId }, select: { isPlatformAdmin: true, isActive: true, suspendedAt: true } });
  if (!u?.isPlatformAdmin || !u.isActive || u.suspendedAt) throw new ForbiddenError("Only platform admins can do that.");
}

const ctxOf = (actor: PlatformActor) => ({ organizationId: "", userId: actor.userId, ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null });

function cleanReason(reason: string | null | undefined, required: boolean) {
  const r = reason?.trim() ?? "";
  if (required && r.length < 5) throw new DomainError("Write the reason (at least 5 characters). It goes in the audit log.", "reason");
  if (r.length > 500) throw new DomainError("Keep the reason under 500 characters.", "reason");
  return r || null;
}

// ───────────────────────────── Overview ─────────────────────────────

/** Platform-wide figures from real records. Sample (demo) organizations are left out of every figure. */
export async function platformOverview(actor: PlatformActor, now = new Date()) {
  await assertPlatformAdmin(actor);
  const live = { organization: { isSample: false } } as const;
  const thisMonth = monthRange(now);
  // Step months from the middle of this one, so day-of-month overflow can't skip or repeat a month.
  const mid = new Date(thisMonth.start.getTime() + 15 * 86_400_000);
  const lastMonth = monthRange(addMonths(mid, -1));
  const sixMonthsAgo = monthRange(addMonths(mid, -5)).start;

  const [
    orgsByStatus, sampleOrgs, newOrgs, users, suspendedUsers, tenantsWithLogin, properties, units, occupied,
    activeLeases, tenants, collectedThis, collectedLast, orgsCreated, payments6m, recent,
  ] = await Promise.all([
    db.organization.groupBy({ by: ["status"], where: { isSample: false }, _count: { _all: true } }),
    db.organization.count({ where: { isSample: true } }),
    db.organization.count({ where: { isSample: false, createdAt: { gte: thisMonth.start, lt: thisMonth.end } } }),
    db.user.count({ where: { memberships: { some: { organization: { isSample: false }, role: { key: { not: "tenant" } } } } } }),
    db.user.count({ where: { suspendedAt: { not: null } } }),
    db.user.count({ where: { memberships: { some: { status: "ACTIVE", organization: { isSample: false }, role: { key: "tenant" } } } } }),
    db.property.count({ where: { ...live, status: { not: "ARCHIVED" } } }),
    db.unit.count({ where: { ...live, status: { not: "INACTIVE" }, property: { status: { not: "ARCHIVED" } } } }),
    db.unit.count({ where: { ...live, status: "OCCUPIED", property: { status: { not: "ARCHIVED" } } } }),
    db.lease.count({ where: { ...live, status: "ACTIVE" } }),
    db.tenant.count({ where: { ...live, status: "ACTIVE" } }),
    db.payment.aggregate({ where: { ...live, status: "COMPLETED", paidAt: { gte: thisMonth.start, lt: thisMonth.end } }, _sum: { amount: true }, _count: true }),
    db.payment.aggregate({ where: { ...live, status: "COMPLETED", paidAt: { gte: lastMonth.start, lt: lastMonth.end } }, _sum: { amount: true } }),
    db.organization.findMany({ where: { isSample: false, createdAt: { gte: sixMonthsAgo } }, select: { createdAt: true } }),
    db.payment.findMany({ where: { ...live, status: "COMPLETED", paidAt: { gte: sixMonthsAgo, lt: thisMonth.end } }, select: { paidAt: true, amount: true } }),
    listPlatformAudit(actor, { page: 1, pageSize: 6 }),
  ]);

  const count = (s: "ACTIVE" | "SUSPENDED") => orgsByStatus.find((g) => g.status === s)?._count._all ?? 0;
  const collected = collectedThis._sum.amount ?? 0;
  const prev = collectedLast._sum.amount ?? 0;

  // Six Kigali months, oldest first: new organizations and money collected across the platform.
  const months = Array.from({ length: 6 }, (_, i) => monthRange(addMonths(mid, i - 5)));
  const inMonth = (d: Date, m: { start: Date; end: Date }) => d >= m.start && d < m.end;
  const trend = months.map((m) => ({
    label: new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "Africa/Kigali" }).format(m.start),
    organizations: orgsCreated.filter((o) => inMonth(o.createdAt, m)).length,
    collected: payments6m.filter((p) => inMonth(p.paidAt, m)).reduce((s, p) => s + p.amount, 0),
  }));

  return {
    organizations: { total: count("ACTIVE") + count("SUSPENDED"), active: count("ACTIVE"), suspended: count("SUSPENDED"), sample: sampleOrgs, newThisMonth: newOrgs },
    users: { staff: users, suspended: suspendedUsers, tenantsWithLogin },
    portfolio: { properties, units, occupied, occupancy: units ? Math.round((occupied / units) * 100) : 0, activeLeases, tenants },
    money: {
      collectedThisMonth: collected,
      paymentsThisMonth: collectedThis._count,
      collectedLastMonth: prev,
      delta: prev > 0 ? Math.round(((collected - prev) / prev) * 100) : null,
    },
    trend,
    recent: recent.entries,
  };
}

// ───────────────────────────── Organizations ─────────────────────────────

export type OrgFilter = "all" | "active" | "suspended" | "sample";

export async function listOrganizations(actor: PlatformActor, opts: { q?: string; filter?: OrgFilter; page?: number } = {}) {
  await assertPlatformAdmin(actor);
  const q = opts.q?.trim();
  const filter = opts.filter ?? "all";
  const where: Prisma.OrganizationWhereInput = {
    ...(filter === "active" ? { status: "ACTIVE", isSample: false } : filter === "suspended" ? { status: "SUSPENDED" } : filter === "sample" ? { isSample: true } : {}),
    ...(q
      ? { OR: [
          { name: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { phone: { contains: q } },
          { members: { some: { user: { OR: [{ email: { contains: q, mode: "insensitive" } }, { fullName: { contains: q, mode: "insensitive" } }] } } } },
        ] }
      : {}),
  };
  const page = Math.max(1, opts.page ?? 1);
  const [total, rows, counts] = await Promise.all([
    db.organization.count({ where }),
    db.organization.findMany({
      where,
      orderBy: [{ status: "desc" }, { createdAt: "desc" }], // suspended first, then newest
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, name: true, email: true, phone: true, city: true, status: true, isSample: true, createdAt: true, suspendedAt: true,
        members: {
          where: { role: { key: "owner" } },
          orderBy: { createdAt: "asc" },
          take: 1,
          select: { user: { select: { id: true, fullName: true, email: true, phone: true, lastLoginAt: true } } },
        },
        _count: { select: { properties: true, units: true, tenants: true } },
      },
    }),
    db.organization.groupBy({ by: ["status", "isSample"], _count: { _all: true } }),
  ]);
  const staff = await db.membership.groupBy({
    by: ["organizationId"],
    where: { organizationId: { in: rows.map((r) => r.id) }, status: "ACTIVE", role: { key: { not: "tenant" } } },
    _count: { _all: true },
  });
  const tally = (pred: (g: (typeof counts)[number]) => boolean) => counts.filter(pred).reduce((s, g) => s + g._count._all, 0);
  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    rows: rows.map(({ members, ...o }) => ({ ...o, owner: members[0]?.user ?? null, staff: staff.find((s) => s.organizationId === o.id)?._count._all ?? 0 })),
    tabs: {
      all: tally(() => true),
      active: tally((g) => g.status === "ACTIVE" && !g.isSample),
      suspended: tally((g) => g.status === "SUSPENDED"),
      sample: tally((g) => g.isSample),
    },
  };
}

/** One organization, read-only: who runs it, what it holds, its money and its recent activity. */
export async function getOrganizationForAdmin(actor: PlatformActor, id: string, now = new Date()) {
  await assertPlatformAdmin(actor);
  const org = await db.organization.findUnique({
    where: { id },
    select: {
      id: true, name: true, businessType: true, email: true, phone: true, address: true, district: true, sector: true, city: true, country: true,
      status: true, isSample: true, createdAt: true, suspendedAt: true, suspendedReason: true, suspendedById: true,
      members: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true, status: true, title: true, createdAt: true,
          role: { select: { key: true, name: true } },
          user: { select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true, lastLoginAt: true, suspendedAt: true, isPlatformAdmin: true } },
        },
      },
    },
  });
  if (!org) throw new NotFoundError("Organization not found.");
  const month = monthRange(now);
  const [properties, units, occupied, activeLeases, tenants, collected, pending, openRepairs, lastSeen, activity, history, suspendedBy] = await Promise.all([
    db.property.count({ where: { organizationId: id, status: { not: "ARCHIVED" } } }),
    db.unit.count({ where: { organizationId: id, status: { not: "INACTIVE" }, property: { status: { not: "ARCHIVED" } } } }),
    db.unit.count({ where: { organizationId: id, status: "OCCUPIED", property: { status: { not: "ARCHIVED" } } } }),
    db.lease.count({ where: { organizationId: id, status: "ACTIVE" } }),
    db.tenant.count({ where: { organizationId: id, status: "ACTIVE" } }),
    db.payment.aggregate({ where: { organizationId: id, status: "COMPLETED", paidAt: { gte: month.start, lt: month.end } }, _sum: { amount: true }, _count: true }),
    db.payment.count({ where: { organizationId: id, status: "PENDING" } }),
    db.maintenanceRequest.count({ where: { organizationId: id, status: { in: ["SUBMITTED", "PENDING_REVIEW", "APPROVED", "ASSIGNED", "IN_PROGRESS"] } } }),
    db.session.aggregate({ where: { organizationId: id }, _max: { lastSeenAt: true } }),
    db.auditLog.findMany({
      where: { organizationId: id, action: { notIn: [...PLATFORM_ACTIONS, "auth.login", "auth.login_failed"] } },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, action: true, entityType: true, createdAt: true, actor: { select: { fullName: true } } },
    }),
    db.auditLog.findMany({
      where: { action: { in: ["platform.org.suspend", "platform.org.reactivate"] }, entityType: "Organization", entityId: id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, action: true, after: true, createdAt: true, actor: { select: { fullName: true } } },
    }),
    org.suspendedById ? db.user.findUnique({ where: { id: org.suspendedById }, select: { fullName: true } }) : null,
  ]);
  const staff = org.members.filter((m) => m.role.key !== "tenant");
  return {
    ...org,
    staff,
    tenantLogins: org.members.filter((m) => m.role.key === "tenant" && m.status === "ACTIVE").length,
    owner: staff.find((m) => m.role.key === "owner")?.user ?? null,
    suspendedByName: suspendedBy?.fullName ?? null,
    stats: {
      properties, units, occupied, occupancy: units ? Math.round((occupied / units) * 100) : 0, activeLeases, tenants,
      collectedThisMonth: collected._sum.amount ?? 0, paymentsThisMonth: collected._count, pendingPayments: pending, openRepairs,
      lastSeenAt: lastSeen._max.lastSeenAt,
    },
    activity,
    history: history.map((h) => ({ ...h, reason: reasonOf(h.after) })),
  };
}

function reasonOf(after: Prisma.JsonValue | null): string | null {
  return after && typeof after === "object" && !Array.isArray(after) && typeof after.reason === "string" ? after.reason : null;
}

/**
 * Suspend an organization that broke its agreement with the platform.
 * Its staff and tenants are signed out at once and can't sign in until it is
 * reactivated. Nothing is deleted: leases, payments and receipts are kept.
 */
export async function suspendOrganization(actor: PlatformActor, id: string, reasonInput: string) {
  await assertPlatformAdmin(actor);
  const reason = cleanReason(reasonInput, true)!;
  return db.$transaction(async (tx) => {
    const org = await tx.organization.findUnique({ where: { id }, select: { id: true, name: true, status: true } });
    if (!org) throw new NotFoundError("Organization not found.");
    if (org.status === "SUSPENDED") throw new DomainError(`${org.name} is already suspended.`);
    const memberIds = (await tx.membership.findMany({ where: { organizationId: id }, select: { userId: true } })).map((m) => m.userId);
    if (memberIds.includes(actor.userId)) throw new DomainError("You belong to this organization, so another platform admin has to suspend it.");
    await tx.organization.update({ where: { id }, data: { status: "SUSPENDED", suspendedAt: new Date(), suspendedReason: reason, suspendedById: actor.userId } });
    // Sign everyone out of it now, not when their session next expires.
    const ended = await tx.session.deleteMany({ where: { organizationId: id } });
    await audit(tx, ctxOf(actor), {
      organizationId: id, action: "platform.org.suspend", entityType: "Organization", entityId: id,
      before: { status: "ACTIVE" }, after: { status: "SUSPENDED", reason, name: org.name, sessionsEnded: ended.count },
    });
    return { name: org.name, sessionsEnded: ended.count };
  }, TX);
}

export async function reactivateOrganization(actor: PlatformActor, id: string, noteInput?: string | null) {
  await assertPlatformAdmin(actor);
  const note = cleanReason(noteInput, false);
  return db.$transaction(async (tx) => {
    const org = await tx.organization.findUnique({ where: { id }, select: { id: true, name: true, status: true, suspendedReason: true } });
    if (!org) throw new NotFoundError("Organization not found.");
    if (org.status === "ACTIVE") throw new DomainError(`${org.name} is already active.`);
    await tx.organization.update({ where: { id }, data: { status: "ACTIVE", suspendedAt: null, suspendedReason: null, suspendedById: null } });
    await audit(tx, ctxOf(actor), {
      organizationId: id, action: "platform.org.reactivate", entityType: "Organization", entityId: id,
      before: { status: "SUSPENDED", reason: org.suspendedReason }, after: { status: "ACTIVE", reason: note, name: org.name },
    });
    return { name: org.name };
  }, TX);
}

// ───────────────────────────── People ─────────────────────────────

export type UserFilter = "all" | "staff" | "tenants" | "suspended" | "admins";

export async function listUsers(actor: PlatformActor, opts: { q?: string; filter?: UserFilter; page?: number } = {}) {
  await assertPlatformAdmin(actor);
  const q = opts.q?.trim();
  const filter = opts.filter ?? "all";
  const byFilter: Record<UserFilter, Prisma.UserWhereInput> = {
    all: {},
    staff: { memberships: { some: { role: { key: { not: "tenant" } } } } },
    tenants: { memberships: { some: { role: { key: "tenant" } } } },
    suspended: { suspendedAt: { not: null } },
    admins: { isPlatformAdmin: true },
  };
  const where: Prisma.UserWhereInput = {
    ...byFilter[filter],
    ...(q ? { OR: [{ fullName: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }] } : {}),
  };
  const page = Math.max(1, opts.page ?? 1);
  const [total, rows, tabCounts] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: [{ suspendedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, fullName: true, email: true, phone: true, avatarUrl: true, lastLoginAt: true, createdAt: true,
        isPlatformAdmin: true, isActive: true, suspendedAt: true,
        memberships: {
          orderBy: { createdAt: "asc" },
          select: { status: true, role: { select: { key: true, name: true } }, organization: { select: { id: true, name: true, status: true } } },
        },
      },
    }),
    Promise.all((Object.keys(byFilter) as UserFilter[]).map(async (k) => [k, await db.user.count({ where: byFilter[k] })] as const)),
  ]);
  return { total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), rows, tabs: Object.fromEntries(tabCounts) as Record<UserFilter, number> };
}

export async function getUserForAdmin(actor: PlatformActor, id: string) {
  await assertPlatformAdmin(actor);
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true, fullName: true, email: true, phone: true, avatarUrl: true, createdAt: true, lastLoginAt: true, emailVerifiedAt: true,
      isPlatformAdmin: true, isActive: true, suspendedAt: true, suspendedReason: true, suspendedById: true, lockedUntil: true,
      memberships: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true, status: true, title: true, createdAt: true,
          role: { select: { key: true, name: true } },
          organization: { select: { id: true, name: true, status: true, isSample: true } },
        },
      },
    },
  });
  if (!user) throw new NotFoundError("Person not found.");
  const [sessions, history, logins, suspendedBy] = await Promise.all([
    db.session.count({ where: { userId: id, expiresAt: { gt: new Date() } } }),
    db.auditLog.findMany({
      where: { action: { in: ["platform.user.suspend", "platform.user.reactivate", "platform.admin.grant", "platform.admin.revoke"] }, entityType: "User", entityId: id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, action: true, after: true, createdAt: true, actor: { select: { fullName: true } } },
    }),
    db.auditLog.findMany({
      where: { actorId: id, action: { in: ["auth.login", "auth.login_failed", "auth.login_blocked", "auth.locked"] } },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, action: true, createdAt: true, ipAddress: true },
    }),
    user.suspendedById ? db.user.findUnique({ where: { id: user.suspendedById }, select: { fullName: true } }) : null,
  ]);
  return { ...user, liveSessions: sessions, history: history.map((h) => ({ ...h, reason: reasonOf(h.after) })), logins, suspendedByName: suspendedBy?.fullName ?? null };
}

/** Suspend one person everywhere (all their organizations). They are signed out at once. */
export async function suspendUser(actor: PlatformActor, id: string, reasonInput: string) {
  await assertPlatformAdmin(actor);
  const reason = cleanReason(reasonInput, true)!;
  if (id === actor.userId) throw new DomainError("You can't suspend your own account.");
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id }, select: { id: true, fullName: true, email: true, suspendedAt: true, isPlatformAdmin: true } });
    if (!user) throw new NotFoundError("Person not found.");
    if (user.isPlatformAdmin) throw new DomainError("Platform admins can't be suspended here. Remove their admin rights first (npm run admin:revoke).");
    if (user.suspendedAt) throw new DomainError(`${user.fullName} is already suspended.`);
    await tx.user.update({ where: { id }, data: { suspendedAt: new Date(), suspendedReason: reason, suspendedById: actor.userId } });
    const ended = await tx.session.deleteMany({ where: { userId: id } });
    await audit(tx, ctxOf(actor), {
      organizationId: null, action: "platform.user.suspend", entityType: "User", entityId: id,
      before: { suspended: false }, after: { suspended: true, reason, name: user.fullName, email: user.email, sessionsEnded: ended.count },
    });
    return { name: user.fullName, sessionsEnded: ended.count };
  }, TX);
}

export async function reactivateUser(actor: PlatformActor, id: string, noteInput?: string | null) {
  await assertPlatformAdmin(actor);
  const note = cleanReason(noteInput, false);
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id }, select: { id: true, fullName: true, email: true, suspendedAt: true, suspendedReason: true } });
    if (!user) throw new NotFoundError("Person not found.");
    if (!user.suspendedAt) throw new DomainError(`${user.fullName} isn't suspended.`);
    await tx.user.update({ where: { id }, data: { suspendedAt: null, suspendedReason: null, suspendedById: null, failedLogins: 0, lockedUntil: null } });
    await audit(tx, ctxOf(actor), {
      organizationId: null, action: "platform.user.reactivate", entityType: "User", entityId: id,
      before: { suspended: true, reason: user.suspendedReason }, after: { suspended: false, reason: note, name: user.fullName, email: user.email },
    });
    return { name: user.fullName };
  }, TX);
}

// ───────────────────────────── Audit log ─────────────────────────────

export async function listPlatformAudit(actor: PlatformActor, opts: { page?: number; pageSize?: number; actions?: PlatformAction[] } = {}) {
  await assertPlatformAdmin(actor);
  const pageSize = opts.pageSize ?? 30;
  const page = Math.max(1, opts.page ?? 1);
  const allowed = opts.actions?.filter((a) => PLATFORM_ACTIONS.includes(a));
  const where: Prisma.AuditLogWhereInput = { action: { in: allowed?.length ? allowed : [...PLATFORM_ACTIONS] } };
  const [total, entries] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true, action: true, entityType: true, entityId: true, after: true, createdAt: true, ipAddress: true,
        actor: { select: { id: true, fullName: true, email: true } },
        organization: { select: { id: true, name: true } },
      },
    }),
  ]);
  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / pageSize)),
    entries: entries.map((e) => {
      const after = (e.after && typeof e.after === "object" && !Array.isArray(e.after) ? e.after : {}) as Record<string, unknown>;
      return {
        id: e.id,
        action: e.action as PlatformAction,
        createdAt: e.createdAt,
        ipAddress: e.ipAddress,
        actorName: e.actor?.fullName ?? "Command line",
        target: { type: e.entityType, id: e.entityId, name: typeof after.name === "string" ? after.name : e.organization?.name ?? null },
        reason: typeof after.reason === "string" ? after.reason : null,
      };
    }),
  };
}

export const PLATFORM_ACTION_LABELS: Record<PlatformAction, string> = {
  "platform.org.suspend": "Suspended organization",
  "platform.org.reactivate": "Reactivated organization",
  "platform.user.suspend": "Suspended person",
  "platform.user.reactivate": "Reactivated person",
  "platform.admin.grant": "Granted platform admin",
  "platform.admin.revoke": "Removed platform admin",
};
