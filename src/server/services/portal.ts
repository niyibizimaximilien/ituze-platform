import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "../db/client";
import { audit } from "../audit";
import { nextCode } from "../sequence";
import { DomainError, NotFoundError } from "../auth/context";
import type { TenantActor } from "../auth/current";
import { scheduleStatus, toDateOnly } from "../domain/rent";
import { kigaliToday } from "@/lib/dates";
import { formatRWF } from "@/lib/format";
import { balanceDue, OPEN_SCHEDULE } from "./rent-ledger";
import { loadPaymentDetail, METHOD_LABELS, PAYABLE_LEASE, paymentBadge } from "./payments";
import { CATEGORIES, type Category, type Priority } from "./maintenance";
import { notifyPermission, notifyUsers, usersWith } from "./notifications";
import { readSettings } from "./settings";

/**
 * The tenant portal. Every query here is pinned to the signed-in tenant's own
 * record (ctx.tenantId): a tenant can never reach another tenant's lease,
 * payments, repairs or messages, whatever id they put in a URL.
 */

type Tx = Prisma.TransactionClient;
const TX = { timeout: 30_000, maxWait: 10_000 };

/** Leases a tenant sees: everything except drafts the manager is still writing. */
const SHOWN_LEASE = { status: { not: "DRAFT" as const } };

export const PORTAL_METHODS = ["MTN_MOMO", "AIRTEL_MONEY", "BANK_TRANSFER"] as const;
export type PortalMethod = (typeof PORTAL_METHODS)[number];

// ── Profile and leases ──

export async function portalProfile(ctx: TenantActor) {
  const t = await db.tenant.findUniqueOrThrow({
    where: { id: ctx.tenantId },
    select: {
      id: true, code: true, fullName: true, photoUrl: true, phone: true, email: true, occupation: true,
      emergencyContactName: true, emergencyContactPhone: true,
      organization: { select: { name: true, phone: true, email: true, address: true, logoUrl: true, settings: true } },
      user: { select: { email: true, lastLoginAt: true } },
    },
  });
  return t;
}

const leaseSelect = {
  id: true, code: true, status: true, startDate: true, endDate: true, moveInDate: true, rentAmount: true, depositAmount: true, depositStatus: true,
  paymentFrequency: true, gracePeriodDays: true, occupants: true, terms: true,
  unit: { select: { id: true, name: true, bedrooms: true, bathrooms: true, floor: true } },
  property: { select: { id: true, name: true, address: true, district: true, city: true, coverImageUrl: true } },
  schedules: { where: { status: { notIn: ["WAIVED", "CANCELLED"] } }, orderBy: { dueDate: "asc" }, select: { id: true, periodStart: true, periodEnd: true, dueDate: true, amountDue: true, amountPaid: true } },
  documents: { orderBy: { createdAt: "desc" }, select: { id: true, category: true, fileName: true, storageKey: true, createdAt: true } },
} satisfies Prisma.LeaseSelect;

export type PortalLease = Prisma.LeaseGetPayload<{ select: typeof leaseSelect }>;

export async function portalLeases(ctx: TenantActor) {
  const leases = await db.lease.findMany({ where: { tenantId: ctx.tenantId, organizationId: ctx.organizationId, ...SHOWN_LEASE }, orderBy: { startDate: "desc" }, select: leaseSelect });
  const rank = (s: string) => (s === "ACTIVE" ? 0 : s === "PENDING_APPROVAL" ? 1 : 2);
  return [...leases].sort((a, b) => rank(a.status) - rank(b.status));
}

/** Money picture for one lease, from its rent schedule. */
export function leaseMoney(lease: Pick<PortalLease, "schedules" | "gracePeriodDays" | "status">, today = kigaliToday()) {
  const rows = lease.schedules.map((s) => ({ ...s, graceDays: lease.gracePeriodDays }));
  const owedNow = balanceDue(rows, today);
  const open = lease.schedules.filter((s) => s.amountPaid < s.amountDue);
  const next = open[0] ?? null;
  const overdue = open.filter((s) => scheduleStatus(s, today, lease.gracePeriodDays) === "OVERDUE");
  const leaseRemaining = open.reduce((s, r) => s + r.amountDue - r.amountPaid, 0);
  const paidTotal = lease.schedules.reduce((s, r) => s + r.amountPaid, 0);
  return {
    owedNow,
    next: next ? { ...next, balance: next.amountDue - next.amountPaid, state: scheduleStatus(next, today, lease.gracePeriodDays) } : null,
    overdueAmount: overdue.reduce((s, r) => s + r.amountDue - r.amountPaid, 0),
    overdueSince: overdue[0]?.dueDate ?? null,
    leaseRemaining,
    paidTotal,
    periodsPaid: lease.schedules.filter((s) => s.amountPaid >= s.amountDue).length,
    periods: lease.schedules.length,
  };
}

// ── Home ──

export async function portalHome(ctx: TenantActor) {
  const today = kigaliToday();
  const [profile, leases, payments, pendingAgg, repairs, openRepairs, conversation, unreadNotes] = await Promise.all([
    portalProfile(ctx),
    portalLeases(ctx),
    db.payment.findMany({ where: { tenantId: ctx.tenantId, organizationId: ctx.organizationId }, orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }], take: 4, select: paymentRowSelect }),
    db.payment.aggregate({ where: { tenantId: ctx.tenantId, organizationId: ctx.organizationId, status: "PENDING" }, _sum: { amount: true }, _count: true }),
    db.maintenanceRequest.findMany({ where: repairWhere(ctx), orderBy: { reportedAt: "desc" }, take: 3, select: repairRowSelect }),
    db.maintenanceRequest.count({ where: { ...repairWhere(ctx), status: { notIn: ["COMPLETED", "REJECTED"] } } }),
    db.conversation.findFirst({ where: { organizationId: ctx.organizationId, tenantId: ctx.tenantId }, select: { id: true } }),
    db.notification.count({ where: { userId: ctx.userId, organizationId: ctx.organizationId, readAt: null } }),
  ]);
  const lease = leases.find((l) => l.status === "ACTIVE") ?? leases[0] ?? null;
  const payable = leases.filter((l) => (PAYABLE_LEASE.status.in as string[]).includes(l.status));
  const owedNow = payable.reduce((s, l) => s + leaseMoney(l, today).owedNow, 0);
  const unreadMessages = conversation ? await unreadFor(ctx, conversation.id) : 0;
  return {
    profile, lease, money: lease ? leaseMoney(lease, today) : null, owedNow,
    pending: { amount: pendingAgg._sum.amount ?? 0, count: pendingAgg._count },
    payments: payments.map(withBadge), repairs, openRepairs, unreadMessages, unreadNotes,
    daysLeft: lease ? Math.round((toDateOnly(lease.endDate).getTime() - today.getTime()) / 86_400_000) : null,
  };
}

// ── Payments ──

const paymentRowSelect = {
  id: true, reference: true, amount: true, method: true, paidAt: true, status: true, transactionRef: true, createdAt: true, recordedById: true,
  lease: { select: { code: true, unit: { select: { name: true } }, property: { select: { name: true } } } },
  receipt: { select: { number: true, voidedAt: true } },
  allocations: { take: 4, select: { schedule: { select: { amountDue: true, amountPaid: true } } } },
} satisfies Prisma.PaymentSelect;

function withBadge<T extends { status: string; allocations: { schedule: { amountDue: number; amountPaid: number } }[] }>(p: T) {
  return { ...p, badge: paymentBadge(p) };
}

export async function portalPayments(ctx: TenantActor, filter?: "pending" | "completed") {
  const where: Prisma.PaymentWhereInput = {
    tenantId: ctx.tenantId, organizationId: ctx.organizationId,
    ...(filter === "pending" ? { status: "PENDING" } : filter === "completed" ? { status: "COMPLETED" } : {}),
  };
  const [rows, paid, count] = await Promise.all([
    db.payment.findMany({ where, orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }], take: 200, select: paymentRowSelect }),
    db.payment.aggregate({ where: { tenantId: ctx.tenantId, organizationId: ctx.organizationId, status: "COMPLETED" }, _sum: { amount: true }, _count: true }),
    db.payment.count({ where: { tenantId: ctx.tenantId, organizationId: ctx.organizationId } }),
  ]);
  return { rows: rows.map(withBadge), paidTotal: paid._sum.amount ?? 0, paidCount: paid._count, count };
}

/** One of the tenant's own payments, with what it paid for. */
export async function portalPayment(ctx: TenantActor, id: string) {
  const own = await db.payment.findFirst({ where: { id, tenantId: ctx.tenantId, organizationId: ctx.organizationId }, select: { id: true } });
  if (!own) throw new NotFoundError("Payment not found.");
  const d = await loadPaymentDetail(ctx.organizationId, id);
  return { ...d, proofs: d.payment.documents, sentByMe: d.payment.recordedById === ctx.userId };
}

/** What the Pay Rent screen needs: where to send money, and what is owed per lease. */
export async function payOptions(ctx: TenantActor) {
  const today = kigaliToday();
  const [profile, leases] = await Promise.all([portalProfile(ctx), portalLeases(ctx)]);
  const payable = leases
    .filter((l) => (PAYABLE_LEASE.status.in as string[]).includes(l.status))
    .map((l) => ({ id: l.id, code: l.code, unit: l.unit.name, property: l.property.name, rentAmount: l.rentAmount, status: l.status, ...leaseMoney(l, today) }))
    .filter((l) => l.status === "ACTIVE" || l.leaseRemaining > 0);
  return { payTo: readSettings(profile.organization.settings).payment, orgName: profile.organization.name, leases: payable, tenantPhone: profile.phone };
}

export type PortalPaymentInput = { leaseId: string; amount: number; method: PortalMethod; transactionRef: string; paidAt: Date; notes?: string | null; idempotencyKey?: string | null };

/**
 * A tenant reports a mobile money or bank payment. It stays PENDING until
 * someone who can verify payments checks it arrived; only then is it put
 * against the rent and a receipt issued.
 */
export async function submitPayment(ctx: TenantActor, input: PortalPaymentInput, proof?: { url: string; name: string; type: string; size: number } | null) {
  if (input.idempotencyKey) {
    const dup = await db.payment.findFirst({ where: { organizationId: ctx.organizationId, idempotencyKey: input.idempotencyKey, tenantId: ctx.tenantId }, select: { id: true } });
    if (dup) return dup;
  }
  if (!(PORTAL_METHODS as readonly string[]).includes(input.method)) throw new DomainError("Choose how you paid.", "method");
  const lease = await db.lease.findFirst({
    where: { id: input.leaseId, tenantId: ctx.tenantId, organizationId: ctx.organizationId, ...PAYABLE_LEASE },
    select: { id: true, propertyId: true, gracePeriodDays: true, status: true, schedules: { where: OPEN_SCHEDULE, select: { amountDue: true, amountPaid: true } }, unit: { select: { name: true } } },
  });
  if (!lease) throw new DomainError("Choose the lease you are paying for.", "leaseId");
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new DomainError("Enter the amount you sent.", "amount");
  const remaining = lease.schedules.reduce((s, r) => s + r.amountDue - r.amountPaid, 0);
  const pending = await db.payment.aggregate({ where: { leaseId: lease.id, status: "PENDING" }, _sum: { amount: true } });
  const room = remaining - (pending._sum.amount ?? 0);
  if (input.amount > room) {
    throw new DomainError(room > 0 ? `That's more than you still owe on this lease (${formatRWF(room)} after payments waiting for checks).` : "Nothing is left to pay on this lease once your pending payments are confirmed.", "amount");
  }
  const ref = input.transactionRef.trim();
  if (ref.length < 4) throw new DomainError("Enter the transaction ID from your MoMo or bank message.", "transactionRef");
  if (toDateOnly(input.paidAt) > kigaliToday()) throw new DomainError("The payment date can't be in the future.", "paidAt");
  if (toDateOnly(input.paidAt) < new Date(kigaliToday().getTime() - 90 * 86_400_000)) throw new DomainError("For payments older than 90 days, message your property manager.", "paidAt");

  try {
    return await db.$transaction(async (tx) => {
      const reference = await nextCode(tx, ctx.organizationId, "payment", "PAY", 6);
      const payment = await tx.payment.create({
        data: {
          organizationId: ctx.organizationId, reference, tenantId: ctx.tenantId, leaseId: lease.id, amount: input.amount, method: input.method,
          transactionRef: ref, paidAt: input.paidAt, notes: input.notes?.trim() || null, idempotencyKey: input.idempotencyKey ?? null, recordedById: ctx.userId, status: "PENDING",
        },
      });
      if (proof) {
        await tx.document.create({ data: { organizationId: ctx.organizationId, category: "payment_proof", fileName: proof.name.slice(0, 200) || "proof", mimeType: proof.type, sizeBytes: proof.size, storageKey: proof.url.replace(/^\/files\//, ""), paymentId: payment.id, tenantId: ctx.tenantId, uploadedById: ctx.userId } });
      }
      await audit(tx, ctx, { action: "payment.submit", entityType: "Payment", entityId: payment.id, after: { ...payment, proof: !!proof } });
      const t = await tx.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId }, select: { fullName: true } });
      await notifyPermission(tx, ctx, "payments.verify", { type: "payment_pending", title: `Tenant payment to verify: ${formatRWF(payment.amount)}`, body: `${t.fullName} · ${METHOD_LABELS[input.method]} · ${ref}`, link: `/payments/${payment.id}`, entityType: "Payment", entityId: payment.id }, lease.propertyId);
      return payment;
    }, TX);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const target = String(e.meta?.target ?? "") + e.message;
      if (/transactionRef/.test(target)) throw new DomainError("That transaction ID was already sent. Check your payments list.", "transactionRef");
      if (/idempotencyKey/.test(target)) {
        const dup = await db.payment.findFirst({ where: { organizationId: ctx.organizationId, idempotencyKey: input.idempotencyKey! }, select: { id: true } });
        if (dup) return dup;
      }
    }
    throw e;
  }
}

// ── Repairs ──

function repairWhere(ctx: TenantActor): Prisma.MaintenanceRequestWhereInput {
  return { organizationId: ctx.organizationId, OR: [{ tenantId: ctx.tenantId }, { reportedById: ctx.userId }] };
}

const repairRowSelect = {
  id: true, code: true, title: true, category: true, priority: true, status: true, reportedAt: true, completedAt: true,
  unit: { select: { name: true } }, property: { select: { name: true } },
} satisfies Prisma.MaintenanceRequestSelect;

export type RepairTab = "open" | "done";

export async function portalRepairs(ctx: TenantActor, tab?: RepairTab) {
  const base = repairWhere(ctx);
  const doneStatuses = ["COMPLETED", "REJECTED"] as ("COMPLETED" | "REJECTED")[];
  const [rows, open, done] = await Promise.all([
    db.maintenanceRequest.findMany({
      where: { AND: [base, tab === "open" ? { status: { notIn: doneStatuses } } : tab === "done" ? { status: { in: doneStatuses } } : {}] },
      orderBy: { reportedAt: "desc" }, take: 200, select: repairRowSelect,
    }),
    db.maintenanceRequest.count({ where: { AND: [base, { status: { notIn: doneStatuses } }] } }),
    db.maintenanceRequest.count({ where: { AND: [base, { status: { in: doneStatuses } }] } }),
  ]);
  return { rows, counts: { open, done, all: open + done } };
}

/**
 * A repair as the tenant sees it: status steps and the reason if turned
 * down. Internal staff notes and costs stay on the staff side.
 */
export async function portalRepair(ctx: TenantActor, id: string) {
  const r = await db.maintenanceRequest.findFirst({
    where: { AND: [repairWhere(ctx), { id }] },
    select: {
      ...repairRowSelect, description: true, rejectedReason: true,
      assignments: { where: { endedAt: null }, take: 1, select: { assignedAt: true, membership: { select: { title: true, user: { select: { fullName: true } } } } } },
      updates: { orderBy: { createdAt: "asc" }, select: { id: true, toStatus: true, createdAt: true } },
      documents: { where: { category: "photo" }, orderBy: { createdAt: "asc" }, select: { id: true, storageKey: true, fileName: true } },
    },
  });
  if (!r) throw new NotFoundError("Repair request not found.");
  const tech = r.assignments[0];
  return { request: r, technician: tech ? { name: tech.membership.user.fullName, title: tech.membership.title, since: tech.assignedAt } : null };
}

/** Units the tenant can report a repair for: their current (or upcoming) homes. */
export async function repairUnits(ctx: TenantActor) {
  const leases = await db.lease.findMany({
    where: { tenantId: ctx.tenantId, organizationId: ctx.organizationId, status: { in: ["ACTIVE", "PENDING_APPROVAL"] } },
    orderBy: { startDate: "desc" },
    select: { unit: { select: { id: true, name: true } }, property: { select: { id: true, name: true } } },
  });
  const seen = new Set<string>();
  return leases.filter((l) => (seen.has(l.unit.id) ? false : (seen.add(l.unit.id), true))).map((l) => ({ id: l.unit.id, name: l.unit.name, propertyId: l.property.id, property: l.property.name }));
}

export type PortalRepairInput = { unitId: string; title: string; description?: string | null; category: Category; priority: Priority };

export async function reportRepair(ctx: TenantActor, input: PortalRepairInput, photos: { url: string; name: string; type: string; size: number }[] = []) {
  const units = await repairUnits(ctx);
  const unit = units.find((u) => u.id === input.unitId);
  if (!unit) throw new DomainError(units.length ? "Choose your unit." : "You need an active lease to report a repair. Message your property manager.", "unitId");
  if (!(CATEGORIES as readonly string[]).includes(input.category)) throw new DomainError("Choose what kind of problem it is.", "category");
  const title = input.title.trim();
  if (title.length < 3) throw new DomainError("Say in a few words what is wrong.", "title");
  // Tenants can raise LOW to URGENT; managers can re-prioritise.
  return db.$transaction(async (tx) => {
    const code = await nextCode(tx, ctx.organizationId, "maintenance", "MR");
    const r = await tx.maintenanceRequest.create({
      data: {
        organizationId: ctx.organizationId, code, propertyId: unit.propertyId, unitId: unit.id, tenantId: ctx.tenantId, title: title.slice(0, 120),
        description: input.description?.trim() || null, category: input.category, priority: input.priority, status: "SUBMITTED", reportedById: ctx.userId,
      },
    });
    await tx.maintenanceUpdate.create({ data: { requestId: r.id, fromStatus: null, toStatus: "SUBMITTED", note: r.description, actorId: ctx.userId } });
    if (photos.length) {
      await tx.document.createMany({
        data: photos.map((p) => ({ organizationId: ctx.organizationId, category: "photo", fileName: p.name.slice(0, 200) || "photo", mimeType: p.type, sizeBytes: p.size, storageKey: p.url.replace(/^\/files\//, ""), maintenanceRequestId: r.id, tenantId: ctx.tenantId, uploadedById: ctx.userId })),
      });
    }
    await audit(tx, ctx, { action: "maintenance.create", entityType: "MaintenanceRequest", entityId: r.id, after: { ...r, photos: photos.length, via: "portal" } });
    const t = await tx.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId }, select: { fullName: true } });
    await notifyPermission(tx, ctx, "maintenance.assign", { type: "maintenance_new", title: `New repair from ${t.fullName}: ${r.title}`, body: `${r.code} · ${unit.name} · ${input.priority.toLowerCase()} priority`, link: `/maintenance/${r.id}`, entityType: "MaintenanceRequest", entityId: r.id }, unit.propertyId);
    return r;
  });
}

// ── Messages with the management ──

async function unreadFor(ctx: TenantActor, conversationId: string) {
  const me = await db.conversationParticipant.findUnique({ where: { conversationId_userId: { conversationId, userId: ctx.userId } }, select: { lastReadAt: true } });
  return db.message.count({ where: { conversationId, senderId: { not: ctx.userId }, ...(me?.lastReadAt ? { createdAt: { gt: me.lastReadAt } } : {}) } });
}

/** The tenant's one conversation with the management, marked read on open. */
export async function portalConversation(ctx: TenantActor) {
  const c = await db.conversation.findFirst({ where: { organizationId: ctx.organizationId, tenantId: ctx.tenantId }, orderBy: { createdAt: "asc" }, select: { id: true } });
  const org = await db.organization.findUniqueOrThrow({ where: { id: ctx.organizationId }, select: { name: true, logoUrl: true, phone: true } });
  if (!c) return { conversationId: null, messages: [], org };
  const messages = await db.message.findMany({
    where: { conversationId: c.id }, orderBy: { createdAt: "desc" }, take: 200,
    select: { id: true, body: true, createdAt: true, senderId: true, sender: { select: { fullName: true, avatarUrl: true } } },
  });
  await db.conversationParticipant.upsert({ where: { conversationId_userId: { conversationId: c.id, userId: ctx.userId } }, create: { conversationId: c.id, userId: ctx.userId, lastReadAt: new Date() }, update: { lastReadAt: new Date() } });
  return { conversationId: c.id, messages: messages.reverse().map((m) => ({ ...m, mine: m.senderId === ctx.userId })), org };
}

export async function portalUnreadMessages(ctx: TenantActor) {
  const c = await db.conversation.findFirst({ where: { organizationId: ctx.organizationId, tenantId: ctx.tenantId }, select: { id: true } });
  return c ? unreadFor(ctx, c.id) : 0;
}

const MAX = 4000;

export async function sendToManager(ctx: TenantActor, bodyIn: string) {
  const body = bodyIn.trim();
  if (!body) throw new DomainError("Write a message.", "body");
  if (body.length > MAX) throw new DomainError(`Keep a message under ${MAX} characters.`, "body");
  const lease = await db.lease.findFirst({ where: { tenantId: ctx.tenantId, status: { in: ["ACTIVE", "PENDING_APPROVAL"] } }, orderBy: { startDate: "desc" }, select: { propertyId: true } });
  const now = new Date();
  return db.$transaction(async (tx: Tx) => {
    let c = await tx.conversation.findFirst({ where: { organizationId: ctx.organizationId, tenantId: ctx.tenantId }, orderBy: { createdAt: "asc" }, select: { id: true, propertyId: true } });
    c ??= await tx.conversation.create({ data: { organizationId: ctx.organizationId, tenantId: ctx.tenantId, propertyId: lease?.propertyId ?? null, lastMessageAt: now }, select: { id: true, propertyId: true } });
    const m = await tx.message.create({ data: { conversationId: c.id, senderId: ctx.userId, body } });
    await tx.conversation.update({ where: { id: c.id }, data: { lastMessageAt: now } });
    await tx.conversationParticipant.upsert({ where: { conversationId_userId: { conversationId: c.id, userId: ctx.userId } }, create: { conversationId: c.id, userId: ctx.userId, lastReadAt: now }, update: { lastReadAt: now } });
    const t = await tx.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId }, select: { fullName: true } });
    const staff = await usersWith(tx, ctx.organizationId, "messages.use", c.propertyId);
    await notifyUsers(tx, ctx.organizationId, staff, { type: "message_new", title: `Message from ${t.fullName}`, body: body.length > 120 ? `${body.slice(0, 117)}...` : body, link: `/messages/${c.id}`, entityType: "Conversation", entityId: c.id }, ctx.userId);
    return m;
  });
}

// ── Files ──

/** Whether a stored file belongs to something this tenant may see. */
export async function tenantMayReadFile(ctx: TenantActor, key: string) {
  const url = `/files/${key}`;
  const [doc, tenant, prop] = await Promise.all([
    db.document.findFirst({
      where: {
        organizationId: ctx.organizationId, storageKey: key,
        OR: [
          { tenantId: ctx.tenantId },
          { lease: { tenantId: ctx.tenantId } },
          { payment: { tenantId: ctx.tenantId } },
          { maintenance: { OR: [{ tenantId: ctx.tenantId }, { reportedById: ctx.userId }] } },
        ],
      },
      select: { id: true },
    }),
    db.tenant.findFirst({ where: { id: ctx.tenantId, photoUrl: url }, select: { id: true } }),
    db.property.findFirst({ where: { organizationId: ctx.organizationId, coverImageUrl: url, leases: { some: { tenantId: ctx.tenantId } } }, select: { id: true } }),
  ]);
  if (doc || tenant || prop) return true;
  const org = await db.organization.findFirst({ where: { id: ctx.organizationId, logoUrl: url }, select: { id: true } });
  return !!org;
}
