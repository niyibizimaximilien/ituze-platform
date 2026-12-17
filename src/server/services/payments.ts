import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "../db/client";
import { audit } from "../audit";
import { nextCode } from "../sequence";
import { assertCan, can, canSeeProperty, DomainError, NotFoundError, propertyScope, type ActorContext } from "../auth/context";
import { allocatePayment, scheduleStatus, toDateOnly } from "../domain/rent";
import { addDays, kigaliToday, monthRange } from "@/lib/dates";
import { balanceDue, OPEN_SCHEDULE } from "./rent-ledger";
import { notifyPermission, notifyTenant } from "./notifications";
import { formatRWF } from "@/lib/format";

type Tx = Prisma.TransactionClient;
const TX = { timeout: 30_000, maxWait: 10_000 };

export const PAYMENT_METHODS = ["MTN_MOMO", "AIRTEL_MONEY", "CASH", "BANK_TRANSFER", "CARD", "CHEQUE", "OTHER"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const METHOD_LABELS: Record<PaymentMethod, string> = {
  MTN_MOMO: "MTN Mobile Money",
  AIRTEL_MONEY: "Airtel Money",
  CASH: "Cash",
  BANK_TRANSFER: "Bank Transfer",
  CARD: "Card",
  CHEQUE: "Cheque",
  OTHER: "Other",
};
export function isPaymentMethod(v: string): v is PaymentMethod {
  return (PAYMENT_METHODS as readonly string[]).includes(v);
}

/** Leases rent can be paid against: live ones, and ended ones that still owe. */
export const PAYABLE_LEASE = { status: { in: ["ACTIVE", "EXPIRED", "TERMINATED", "RENEWED"] as ("ACTIVE" | "EXPIRED" | "TERMINATED" | "RENEWED")[] } };

// ── Allocation ──

/**
 * Apply a COMPLETED payment to its lease's rent schedule. Rows are locked so
 * two payments can't both fill the same period. The chosen billing period is
 * filled first, then the oldest open periods, then future ones (paying ahead).
 * Refuses an amount larger than everything the lease still owes.
 */
async function applyPayment(tx: Tx, ctx: ActorContext, payment: { id: string; leaseId: string; amount: number }, preferredScheduleId?: string | null) {
  await tx.$queryRaw`SELECT id FROM "RentSchedule" WHERE "leaseId" = ${payment.leaseId} FOR UPDATE`;
  const lease = await tx.lease.findUniqueOrThrow({ where: { id: payment.leaseId }, select: { gracePeriodDays: true } });
  const open = await tx.rentSchedule.findMany({ where: { leaseId: payment.leaseId, ...OPEN_SCHEDULE }, orderBy: { dueDate: "asc" } });
  const preferred = preferredScheduleId ? open.find((s) => s.id === preferredScheduleId) : undefined;
  const first = preferred ? allocatePayment(Math.min(payment.amount, preferred.amountDue - preferred.amountPaid), [preferred]) : { allocations: [], unallocated: 0 };
  const firstTotal = first.allocations.reduce((s, a) => s + a.amount, 0);
  const rest = payment.amount - firstTotal > 0
    ? allocatePayment(payment.amount - firstTotal, open.filter((s) => s.id !== preferred?.id))
    : { allocations: [], unallocated: 0 };
  if (rest.unallocated > 0) {
    const owed = open.reduce((s, o) => s + o.amountDue - o.amountPaid, 0);
    throw new DomainError(`That's more than this lease still owes (RWF ${owed.toLocaleString("en-RW")} for the whole lease).`, "amount");
  }
  const allocations = [...first.allocations, ...rest.allocations];
  const today = kigaliToday();
  for (const a of allocations) {
    const s = open.find((o) => o.id === a.scheduleId)!;
    const amountPaid = s.amountPaid + a.amount;
    await tx.rentSchedule.update({ where: { id: s.id }, data: { amountPaid, status: scheduleStatus({ ...s, amountPaid }, today, lease.gracePeriodDays) } });
  }
  await tx.paymentAllocation.createMany({ data: allocations.map((a) => ({ paymentId: payment.id, ...a })) });
  const number = await nextCode(tx, ctx.organizationId, "receipt", "RCPT", 6);
  await tx.receipt.create({ data: { organizationId: ctx.organizationId, paymentId: payment.id, number, issuedById: ctx.userId } });
  return allocations;
}

// ── Recording ──

function paymentConfirmed(p: { id: string; amount: number; reference: string }) {
  return { type: "payment_update" as const, title: `Payment confirmed: ${formatRWF(p.amount)}`, body: `${p.reference} · your receipt is ready`, link: `/portal/payments/${p.id}`, entityType: "Payment", entityId: p.id };
}

export type PaymentInput = {
  leaseId: string;
  amount: number;
  method: PaymentMethod;
  paidAt: Date;
  transactionRef?: string | null;
  scheduleId?: string | null;
  notes?: string | null;
  idempotencyKey?: string | null;
};

/**
 * Record a rent payment. Staff who can verify payments record it as COMPLETED
 * (allocated and receipted at once); others record it PENDING until verified.
 * A repeated submit with the same idempotency key returns the first payment.
 */
export async function recordPayment(ctx: ActorContext, input: PaymentInput) {
  assertCan(ctx, "payments.record");
  if (input.idempotencyKey) {
    const dup = await db.payment.findFirst({ where: { organizationId: ctx.organizationId, idempotencyKey: input.idempotencyKey }, select: { id: true } });
    if (dup) return dup;
  }
  const lease = await db.lease.findFirst({ where: { id: input.leaseId, organizationId: ctx.organizationId, ...PAYABLE_LEASE }, select: { id: true, tenantId: true, propertyId: true, tenant: { select: { fullName: true } } } });
  if (!lease || !canSeeProperty(ctx, lease.propertyId)) throw new DomainError("Choose a tenant with a lease.", "leaseId");
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new DomainError("Enter the amount paid.", "amount");
  const paidAt = input.paidAt;
  if (toDateOnly(paidAt) > kigaliToday()) throw new DomainError("The payment date can't be in the future.", "paidAt");
  const ref = input.transactionRef?.trim() || null;
  if (!ref && (input.method === "MTN_MOMO" || input.method === "AIRTEL_MONEY" || input.method === "BANK_TRANSFER")) {
    throw new DomainError("Enter the transaction ID from the mobile money or bank message.", "transactionRef");
  }
  const complete = can(ctx, "payments.verify");

  try {
    return await db.$transaction(async (tx) => {
      const reference = await nextCode(tx, ctx.organizationId, "payment", "PAY", 6);
      const payment = await tx.payment.create({
        data: {
          organizationId: ctx.organizationId, reference, tenantId: lease.tenantId, leaseId: lease.id, amount: input.amount, method: input.method,
          transactionRef: ref, paidAt, notes: input.notes ?? null, idempotencyKey: input.idempotencyKey ?? null, recordedById: ctx.userId,
          status: complete ? "COMPLETED" : "PENDING", verifiedById: complete ? ctx.userId : null, verifiedAt: complete ? new Date() : null,
        },
      });
      const allocations = complete ? await applyPayment(tx, ctx, payment, input.scheduleId) : [];
      await audit(tx, ctx, { action: "payment.record", entityType: "Payment", entityId: payment.id, after: { ...payment, allocations, preferredScheduleId: input.scheduleId ?? null } });
      await notifyPermission(tx, ctx, "payments.verify", complete
        ? { type: "payment_received", title: `Payment received: ${formatRWF(payment.amount)}`, body: `${lease.tenant.fullName} · ${reference}`, link: `/payments/${payment.id}`, entityType: "Payment", entityId: payment.id }
        : { type: "payment_pending", title: `Payment to verify: ${formatRWF(payment.amount)}`, body: `${lease.tenant.fullName} · ${reference}`, link: `/payments/${payment.id}`, entityType: "Payment", entityId: payment.id }, lease.propertyId);
      if (complete) await notifyTenant(tx, ctx.organizationId, lease.tenantId, paymentConfirmed(payment), ctx.userId);
      return payment;
    }, TX);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const target = String(e.meta?.target ?? "") + e.message;
      if (/transactionRef/.test(target)) throw new DomainError("That transaction ID has already been recorded.", "transactionRef");
      if (/idempotencyKey/.test(target)) {
        const dup = await db.payment.findFirst({ where: { organizationId: ctx.organizationId, idempotencyKey: input.idempotencyKey! }, select: { id: true } });
        if (dup) return dup;
      }
    }
    throw e;
  }
}

async function loadOwn(ctx: ActorContext, id: string) {
  const p = await db.payment.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { lease: { select: { propertyId: true } } } });
  if (!p || !canSeeProperty(ctx, p.lease.propertyId)) throw new NotFoundError("Payment not found.");
  return p;
}

/** Confirm a PENDING payment: allocate it and issue the receipt. */
export async function verifyPayment(ctx: ActorContext, id: string, scheduleId?: string | null) {
  assertCan(ctx, "payments.verify");
  const p = await loadOwn(ctx, id);
  if (p.status !== "PENDING") throw new DomainError("Only pending payments can be verified.");
  return db.$transaction(async (tx) => {
    const after = await tx.payment.update({ where: { id }, data: { status: "COMPLETED", verifiedById: ctx.userId, verifiedAt: new Date() } });
    const allocations = await applyPayment(tx, ctx, after, scheduleId);
    await audit(tx, ctx, { action: "payment.verify", entityType: "Payment", entityId: id, before: { status: p.status }, after: { status: after.status, allocations } });
    await notifyTenant(tx, ctx.organizationId, after.tenantId, paymentConfirmed(after), ctx.userId);
    return after;
  }, TX);
}

/** Turn down a PENDING payment that never arrived. Nothing was allocated, so nothing to undo. */
export async function rejectPayment(ctx: ActorContext, id: string, reason: string) {
  assertCan(ctx, "payments.verify");
  const p = await loadOwn(ctx, id);
  if (p.status !== "PENDING") throw new DomainError("Only pending payments can be rejected.");
  return db.$transaction(async (tx) => {
    const after = await tx.payment.update({ where: { id }, data: { status: "FAILED", reversalReason: reason, reversedById: ctx.userId, reversedAt: new Date() } });
    await audit(tx, ctx, { action: "payment.reject", entityType: "Payment", entityId: id, before: { status: p.status }, after: { status: after.status, reason } });
    await notifyTenant(tx, ctx.organizationId, after.tenantId, { type: "payment_update", title: `Payment not confirmed: ${formatRWF(after.amount)}`, body: reason || after.reference, link: `/portal/payments/${id}`, entityType: "Payment", entityId: id }, ctx.userId);
    return after;
  });
}

/**
 * Reverse a COMPLETED payment recorded in error (or bounced). The rent it
 * covered is owed again, the receipt is voided; the payment and its
 * allocations stay on record for the audit trail.
 */
export async function reversePayment(ctx: ActorContext, id: string, reason: string) {
  assertCan(ctx, "payments.verify");
  const p = await loadOwn(ctx, id);
  if (p.status !== "COMPLETED") throw new DomainError("Only completed payments can be reversed.");
  if (!reason.trim()) throw new DomainError("Say why the payment is being reversed.", "reason");
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "RentSchedule" WHERE "leaseId" = ${p.leaseId} FOR UPDATE`;
    const lease = await tx.lease.findUniqueOrThrow({ where: { id: p.leaseId }, select: { gracePeriodDays: true } });
    const allocs = await tx.paymentAllocation.findMany({ where: { paymentId: id }, include: { schedule: true } });
    const today = kigaliToday();
    for (const a of allocs) {
      const amountPaid = Math.max(0, a.schedule.amountPaid - a.amount);
      const keep = a.schedule.status === "CANCELLED" || a.schedule.status === "WAIVED";
      await tx.rentSchedule.update({ where: { id: a.scheduleId }, data: { amountPaid, ...(keep ? {} : { status: scheduleStatus({ ...a.schedule, amountPaid }, today, lease.gracePeriodDays) }) } });
    }
    await tx.receipt.updateMany({ where: { paymentId: id, voidedAt: null }, data: { voidedAt: new Date() } });
    const after = await tx.payment.update({ where: { id }, data: { status: "REVERSED", reversedById: ctx.userId, reversedAt: new Date(), reversalReason: reason } });
    await audit(tx, ctx, { action: "payment.reverse", entityType: "Payment", entityId: id, before: { status: p.status }, after: { status: after.status, reason, restored: allocs.map((a) => ({ scheduleId: a.scheduleId, amount: a.amount })) } });
    return after;
  }, TX);
}

/** Note that a receipt was shared with the tenant (WhatsApp / SMS / print). */
export async function markReceiptShared(ctx: ActorContext, paymentId: string, sentTo: string) {
  assertCan(ctx, "payments.view");
  const p = await loadOwn(ctx, paymentId);
  await db.$transaction(async (tx) => {
    await tx.receipt.updateMany({ where: { paymentId: p.id, voidedAt: null }, data: { sentAt: new Date(), sentTo } });
    await audit(tx, ctx, { action: "receipt.share", entityType: "Payment", entityId: p.id, after: { sentTo } });
  });
}

// ── Reading ──

const paymentListSelect = {
  id: true, reference: true, amount: true, method: true, paidAt: true, status: true, transactionRef: true,
  tenant: { select: { id: true, fullName: true, photoUrl: true, phone: true } },
  lease: { select: { id: true, code: true, unit: { select: { id: true, name: true } }, property: { select: { id: true, name: true } } } },
  receipt: { select: { number: true } },
  allocations: { take: 4, select: { schedule: { select: { amountDue: true, amountPaid: true } } } },
} satisfies Prisma.PaymentSelect;

/** Paid / Partial / Pending / Reversed… as shown in lists: a completed payment that left its period short reads as Partial. */
export function paymentBadge(p: { status: string; allocations: { schedule: { amountDue: number; amountPaid: number } }[] }) {
  if (p.status !== "COMPLETED") return p.status;
  return p.allocations.some((a) => a.schedule.amountPaid < a.schedule.amountDue) ? "PARTIAL" : "COMPLETED";
}

export type PaymentFilter = { status?: string; method?: string; q?: string; from?: Date; to?: Date; propertyId?: string; tenantId?: string; leaseId?: string };

function paymentWhere(ctx: ActorContext, f: PaymentFilter): Prisma.PaymentWhereInput {
  const scope = propertyScope(ctx);
  return {
    organizationId: ctx.organizationId,
    ...(scope.propertyId || f.propertyId ? { lease: { propertyId: f.propertyId ?? scope.propertyId, ...(f.propertyId && scope.propertyId ? { AND: [{ propertyId: scope.propertyId }] } : {}) } } : {}),
    ...(f.status ? { status: f.status as Prisma.EnumPaymentStatusFilter["equals"] } : {}),
    ...(f.method && isPaymentMethod(f.method) ? { method: f.method } : {}),
    ...(f.tenantId ? { tenantId: f.tenantId } : {}),
    ...(f.leaseId ? { leaseId: f.leaseId } : {}),
    ...(f.from || f.to ? { paidAt: { ...(f.from ? { gte: f.from } : {}), ...(f.to ? { lt: f.to } : {}) } } : {}),
    ...(f.q
      ? { OR: [
          { reference: { contains: f.q, mode: "insensitive" } },
          { transactionRef: { contains: f.q, mode: "insensitive" } },
          { tenant: { fullName: { contains: f.q, mode: "insensitive" } } },
          { lease: { unit: { name: { contains: f.q, mode: "insensitive" } } } },
          { receipt: { number: { contains: f.q, mode: "insensitive" } } },
        ] }
      : {}),
  };
}

export async function listPayments(ctx: ActorContext, f: PaymentFilter = {}, page = 1, pageSize = 50) {
  assertCan(ctx, "payments.view");
  const where = paymentWhere(ctx, f);
  const [items, total, sum] = await Promise.all([
    db.payment.findMany({ where, orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }], skip: (page - 1) * pageSize, take: pageSize, select: paymentListSelect }),
    db.payment.count({ where }),
    db.payment.aggregate({ where: { ...where, status: "COMPLETED" }, _sum: { amount: true } }),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / pageSize)), completedSum: sum._sum.amount ?? 0 };
}

/** Every payment matching a filter, for CSV export (capped). */
export async function exportPayments(ctx: ActorContext, f: PaymentFilter) {
  assertCan(ctx, "reports.export", "payments.view");
  return db.payment.findMany({ where: paymentWhere(ctx, f), orderBy: { paidAt: "desc" }, take: 10_000, select: { ...paymentListSelect, notes: true, verifiedAt: true } });
}

/** Full payment record (no access check: callers check who may see it). */
export async function loadPaymentDetail(organizationId: string, id: string) {
  const p = await db.payment.findFirst({
    where: { id, organizationId },
    include: {
      tenant: { select: { id: true, fullName: true, phone: true, email: true, photoUrl: true, code: true } },
      lease: {
        select: {
          id: true, code: true, propertyId: true, gracePeriodDays: true, rentAmount: true,
          unit: { select: { id: true, name: true } }, property: { select: { id: true, name: true, address: true, district: true } },
          schedules: { where: { status: { notIn: ["WAIVED", "CANCELLED"] } }, select: { dueDate: true, amountDue: true, amountPaid: true } },
        },
      },
      allocations: { orderBy: { schedule: { periodStart: "asc" } }, select: { amount: true, schedule: { select: { id: true, periodStart: true, periodEnd: true, dueDate: true, amountDue: true, amountPaid: true } } } },
      receipt: true,
      documents: { where: { category: "payment_proof" }, select: { id: true, storageKey: true, fileName: true } },
    },
  });
  if (!p) throw new NotFoundError("Payment not found.");
  const userIds = [p.recordedById, p.verifiedById, p.reversedById, p.receipt?.issuedById].filter((x): x is string => !!x);
  const users = userIds.length ? await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, fullName: true } }) : [];
  const name = (uid: string | null | undefined) => users.find((u) => u.id === uid)?.fullName ?? null;
  const today = kigaliToday();
  const rows = p.lease.schedules.map((s) => ({ ...s, graceDays: p.lease.gracePeriodDays }));
  const org = await db.organization.findUnique({ where: { id: organizationId }, select: { name: true, phone: true, email: true, address: true, logoUrl: true, settings: true } });
  return {
    payment: p,
    outstanding: balanceDue(rows, today),
    leaseRemaining: rows.reduce((s, r) => s + r.amountDue - r.amountPaid, 0),
    recordedBy: name(p.recordedById),
    verifiedBy: name(p.verifiedById),
    reversedBy: name(p.reversedById),
    org,
  };
}

export async function getPayment(ctx: ActorContext, id: string) {
  assertCan(ctx, "payments.view");
  const d = await loadPaymentDetail(ctx.organizationId, id);
  if (!canSeeProperty(ctx, d.payment.lease.propertyId)) throw new NotFoundError("Payment not found.");
  return d;
}

/** Form data for Record Payment: every payable lease with its open periods. */
export async function paymentFormOptions(ctx: ActorContext) {
  assertCan(ctx, "payments.record");
  const leases = await db.lease.findMany({
    where: {
      organizationId: ctx.organizationId, ...propertyScope(ctx),
      OR: [{ status: "ACTIVE" }, { ...PAYABLE_LEASE, schedules: { some: { ...OPEN_SCHEDULE, dueDate: { lte: kigaliToday() } } } }],
    },
    orderBy: [{ tenant: { fullName: "asc" } }, { startDate: "desc" }],
    select: {
      id: true, code: true, status: true, rentAmount: true,
      tenant: { select: { id: true, fullName: true } },
      unit: { select: { id: true, name: true } },
      property: { select: { id: true, name: true } },
      schedules: { where: OPEN_SCHEDULE, orderBy: { dueDate: "asc" }, select: { id: true, periodStart: true, periodEnd: true, dueDate: true, amountDue: true, amountPaid: true } },
    },
  });
  return leases;
}

// ── Overview numbers (mockups 15 / 21) ──

function pctChange(now: number, before: number) {
  if (!before) return null;
  return Math.round(((now - before) / before) * 100);
}

export async function paymentStats(ctx: ActorContext) {
  assertCan(ctx, "payments.view");
  const today = kigaliToday();
  const month = monthRange();
  const last = monthRange(new Date(month.start.getTime() - 1));
  const scope = propertyScope(ctx);
  const leaseScope = scope.propertyId ? { lease: { propertyId: scope.propertyId } } : {};
  const base = { organizationId: ctx.organizationId, ...leaseScope };
  // Schedule dueDate is a calendar date, so the Kigali month is [1st, 1st of next) in date terms.
  const mStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const mEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1));
  const schedBase = { organizationId: ctx.organizationId, lease: { ...PAYABLE_LEASE, ...(scope.propertyId ? { propertyId: scope.propertyId } : {}) } };

  const [collected, collectedLast, pending, open, monthDue, weekCount] = await Promise.all([
    db.payment.aggregate({ where: { ...base, status: "COMPLETED", paidAt: { gte: month.start, lt: month.end } }, _sum: { amount: true }, _count: true }),
    db.payment.aggregate({ where: { ...base, status: "COMPLETED", paidAt: { gte: last.start, lt: last.end } }, _sum: { amount: true } }),
    db.payment.aggregate({ where: { ...base, status: "PENDING" }, _sum: { amount: true }, _count: true }),
    db.rentSchedule.findMany({ where: { ...schedBase, ...OPEN_SCHEDULE, dueDate: { lte: addDays(today, 7) } }, select: { dueDate: true, amountDue: true, amountPaid: true, leaseId: true, lease: { select: { gracePeriodDays: true } } } }),
    db.rentSchedule.aggregate({ where: { ...schedBase, status: { notIn: ["WAIVED", "CANCELLED"] }, dueDate: { gte: mStart, lt: mEnd } }, _sum: { amountDue: true, amountPaid: true } }),
    db.payment.aggregate({ where: { ...base, status: "COMPLETED", paidAt: { gte: new Date(addDays(today, -6).getTime() - 2 * 3600_000) } }, _sum: { amount: true }, _count: true }),
  ]);
  let overdue = 0;
  const overdueLeases = new Set<string>();
  let dueWeek = 0;
  const dueWeekLeases = new Set<string>();
  for (const s of open) {
    const bal = s.amountDue - s.amountPaid;
    if (scheduleStatus(s, today, s.lease.gracePeriodDays) === "OVERDUE") { overdue += bal; overdueLeases.add(s.leaseId); }
    else { dueWeek += bal; dueWeekLeases.add(s.leaseId); }
  }
  const c = collected._sum.amount ?? 0;
  const dueAmt = monthDue._sum.amountDue ?? 0;
  const duePaid = monthDue._sum.amountPaid ?? 0;
  return {
    collectedThisMonth: c,
    collectedCount: collected._count,
    collectedDelta: pctChange(c, collectedLast._sum.amount ?? 0),
    pendingAmount: pending._sum.amount ?? 0,
    pendingCount: pending._count,
    overdue,
    overdueTenants: overdueLeases.size,
    dueThisWeek: dueWeek,
    dueThisWeekCount: dueWeekLeases.size,
    monthDue: dueAmt,
    monthDuePaid: duePaid,
    monthDueLeft: Math.max(0, dueAmt - duePaid),
    last7DaysAmount: weekCount._sum.amount ?? 0,
    last7DaysCount: weekCount._count,
  };
}

/**
 * Rent that needs collecting: every open period whose due date has arrived
 * or falls within `aheadDays`, one row per lease, oldest due first.
 */
export async function dueList(ctx: ActorContext, opts: { aheadDays?: number; overdueOnly?: boolean; q?: string } = {}) {
  assertCan(ctx, "payments.view", "arrears.view");
  const today = kigaliToday();
  const scope = propertyScope(ctx);
  const rows = await db.rentSchedule.findMany({
    where: {
      organizationId: ctx.organizationId, ...OPEN_SCHEDULE, dueDate: { lte: addDays(today, opts.aheadDays ?? 7) },
      lease: {
        ...PAYABLE_LEASE, ...(scope.propertyId ? { propertyId: scope.propertyId } : {}),
        ...(opts.q ? { OR: [{ tenant: { fullName: { contains: opts.q, mode: "insensitive" } } }, { unit: { name: { contains: opts.q, mode: "insensitive" } } }, { property: { name: { contains: opts.q, mode: "insensitive" } } }] } : {}),
      },
    },
    orderBy: { dueDate: "asc" },
    select: {
      id: true, dueDate: true, periodStart: true, periodEnd: true, amountDue: true, amountPaid: true,
      lease: { select: { id: true, code: true, gracePeriodDays: true, tenant: { select: { id: true, fullName: true, phone: true, photoUrl: true } }, unit: { select: { id: true, name: true } }, property: { select: { id: true, name: true } } } },
    },
  });
  const byLease = new Map<string, { lease: (typeof rows)[number]["lease"]; balance: number; oldest: Date; periods: number; state: string; scheduleId: string }>();
  for (const r of rows) {
    const state = scheduleStatus(r, today, r.lease.gracePeriodDays);
    if (opts.overdueOnly && state !== "OVERDUE") continue;
    const cur = byLease.get(r.lease.id);
    const bal = r.amountDue - r.amountPaid;
    if (cur) { cur.balance += bal; cur.periods += 1; if (state === "OVERDUE") cur.state = "OVERDUE"; }
    else byLease.set(r.lease.id, { lease: r.lease, balance: bal, oldest: r.dueDate, periods: 1, state, scheduleId: r.id });
  }
  return [...byLease.values()].map((d) => ({ ...d, daysLate: Math.max(0, Math.round((today.getTime() - toDateOnly(d.oldest).getTime()) / 86_400_000)) }));
}
