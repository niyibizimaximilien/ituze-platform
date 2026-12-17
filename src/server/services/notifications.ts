import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { db } from "../db/client";
import type { ActorContext } from "../auth/context";
import type { PermissionKey } from "../auth/permissions";

type AnyDb = PrismaClient | Prisma.TransactionClient;

/** Every kind of in-app alert, with who gets it. Shown on Settings → Notifications. */
export const NOTIFICATION_TYPES = {
  payment_pending: { label: "Payments to verify", description: "A payment was recorded and waits for verification.", group: "Payments", audience: "staff" },
  payment_received: { label: "Payments received", description: "A rent payment was completed.", group: "Payments", audience: "staff" },
  lease_pending: { label: "Leases to approve", description: "A new lease waits for approval.", group: "Leases", audience: "staff" },
  maintenance_new: { label: "New repair requests", description: "Someone logged a maintenance request.", group: "Maintenance", audience: "staff" },
  maintenance_assigned: { label: "Jobs assigned to me", description: "A repair was assigned to you.", group: "Maintenance", audience: "staff" },
  maintenance_done: { label: "Repairs completed", description: "A technician finished a repair.", group: "Maintenance", audience: "staff" },
  expense_pending: { label: "Expenses to approve", description: "An expense waits for approval.", group: "Expenses", audience: "staff" },
  expense_decided: { label: "My expenses decided", description: "An expense you recorded was approved or rejected.", group: "Expenses", audience: "staff" },
  team_joined: { label: "Team changes", description: "Someone accepted an invitation and joined.", group: "Team", audience: "staff" },
  tenant_joined: { label: "Tenant accounts", description: "A tenant opened their portal account.", group: "Tenants", audience: "staff" },
  message_new: { label: "New messages", description: "Someone sent you a message.", group: "Messages", audience: "all" },
  payment_update: { label: "My payments", description: "A payment you sent was confirmed or turned down.", group: "Payments", audience: "tenant" },
  repair_update: { label: "My repair requests", description: "A repair you reported moved forward.", group: "Repairs", audience: "tenant" },
} as const;

function typesFor(ctx: Pick<ActorContext, "roleKey">) {
  const who = ctx.roleKey === "tenant" ? "tenant" : "staff";
  return (Object.keys(NOTIFICATION_TYPES) as NotificationType[]).filter((t) => {
    const a: string = NOTIFICATION_TYPES[t].audience;
    return a === "all" || a === who;
  });
}
export type NotificationType = keyof typeof NOTIFICATION_TYPES;

export type NotificationInput = { type: NotificationType; title: string; body?: string | null; link?: string | null; entityType?: string; entityId?: string };

/** Create alerts for these users, skipping anyone who turned this type off (and the person who caused it). */
export async function notifyUsers(tx: AnyDb, organizationId: string, userIds: string[], n: NotificationInput, exceptUserId?: string | null) {
  const ids = [...new Set(userIds)].filter((id) => id && id !== exceptUserId);
  if (!ids.length) return 0;
  const off = await tx.notificationPreference.findMany({ where: { userId: { in: ids }, type: n.type, inApp: false }, select: { userId: true } });
  const muted = new Set(off.map((o) => o.userId));
  const to = ids.filter((id) => !muted.has(id));
  if (!to.length) return 0;
  await tx.notification.createMany({
    data: to.map((userId) => ({ organizationId, userId, type: n.type, title: n.title, body: n.body ?? null, link: n.link ?? null, entityType: n.entityType ?? null, entityId: n.entityId ?? null })),
  });
  return to.length;
}

/** Active members whose role has `permission` and who can see `propertyId` (when given). */
export async function usersWith(tx: AnyDb, organizationId: string, permission: PermissionKey, propertyId?: string | null) {
  const rows = await tx.membership.findMany({
    where: {
      organizationId, status: "ACTIVE", user: { isActive: true },
      // Staff only: tenant portal accounts never receive staff alerts.
      role: { key: { not: "tenant" }, permissions: { some: { permissionKey: permission } } },
      ...(propertyId ? { OR: [{ allProperties: true }, { propertyAccess: { some: { propertyId } } }] } : {}),
    },
    select: { userId: true },
  });
  return rows.map((r) => r.userId);
}

/** Alert everyone who can act on something (e.g. all verifiers for a pending payment). */
export async function notifyPermission(tx: AnyDb, ctx: Pick<ActorContext, "organizationId" | "userId">, permission: PermissionKey, n: NotificationInput, propertyId?: string | null) {
  return notifyUsers(tx, ctx.organizationId, await usersWith(tx, ctx.organizationId, permission, propertyId), n, ctx.userId);
}

const PAGE = 30;

export async function listNotifications(ctx: ActorContext, opts: { unread?: boolean; page?: number } = {}) {
  const where = { userId: ctx.userId, organizationId: ctx.organizationId, ...(opts.unread ? { readAt: null } : {}) };
  const page = Math.max(1, opts.page ?? 1);
  const [items, total, unread] = await Promise.all([
    db.notification.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE }),
    db.notification.count({ where }),
    db.notification.count({ where: { userId: ctx.userId, organizationId: ctx.organizationId, readAt: null } }),
  ]);
  return { items, total, unread, page, pages: Math.max(1, Math.ceil(total / PAGE)) };
}

/** Mark one alert read and return where it points. Only the owner's own alerts. */
export async function openNotification(ctx: ActorContext, id: string) {
  const n = await db.notification.findFirst({ where: { id, userId: ctx.userId, organizationId: ctx.organizationId } });
  if (!n) return null;
  if (!n.readAt) await db.notification.update({ where: { id }, data: { readAt: new Date() } });
  return n.link && n.link.startsWith("/") && !n.link.startsWith("//") ? n.link : "/notifications";
}

export async function markAllRead(ctx: ActorContext) {
  const r = await db.notification.updateMany({ where: { userId: ctx.userId, organizationId: ctx.organizationId, readAt: null }, data: { readAt: new Date() } });
  return r.count;
}

export async function getPreferences(ctx: ActorContext) {
  const rows = await db.notificationPreference.findMany({ where: { userId: ctx.userId } });
  return typesFor(ctx).map((type) => ({ type, ...NOTIFICATION_TYPES[type], inApp: rows.find((r) => r.type === type)?.inApp ?? true }));
}

export async function savePreferences(ctx: ActorContext, enabled: Set<string>) {
  const types = typesFor(ctx);
  await db.$transaction(types.map((type) => db.notificationPreference.upsert({
    where: { userId_type: { userId: ctx.userId, type } },
    create: { userId: ctx.userId, type, inApp: enabled.has(type) },
    update: { inApp: enabled.has(type) },
  })));
}

/** Alert a tenant through their portal account, when they have an active one. */
export async function notifyTenant(tx: AnyDb, organizationId: string, tenantId: string | null | undefined, n: NotificationInput, exceptUserId?: string | null) {
  if (!tenantId) return 0;
  const t = await tx.tenant.findFirst({
    where: { id: tenantId, organizationId, userId: { not: null }, user: { isActive: true, memberships: { some: { organizationId, status: "ACTIVE", role: { key: "tenant" } } } } },
    select: { userId: true },
  });
  return t?.userId ? notifyUsers(tx, organizationId, [t.userId], n, exceptUserId) : 0;
}
