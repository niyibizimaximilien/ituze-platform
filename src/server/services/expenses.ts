import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db/client";
import { audit } from "../audit";
import { nextCode } from "../sequence";
import { assertCan, can, canSeeProperty, DomainError, NotFoundError, propertyScope, type ActorContext } from "../auth/context";
import { toDateOnly } from "../domain/rent";
import { kigaliToday } from "@/lib/dates";
import type { PaymentMethod } from "./payments";
import { notifyPermission, notifyUsers } from "./notifications";
import { formatRWF } from "@/lib/format";

/** Calendar month [start, next start) as date-only values (Expense.paidAt is a @db.Date). */
export function monthBounds(d: Date, offset = 0) {
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1));
  const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset + 1, 1));
  return { start, end };
}

function scope(ctx: ActorContext): Prisma.ExpenseWhereInput {
  const s = propertyScope(ctx);
  // Scoped managers see their properties' costs, not organization-wide ones.
  return { organizationId: ctx.organizationId, ...(s.propertyId ? { propertyId: s.propertyId } : {}) };
}

export async function listCategories(ctx: ActorContext) {
  return db.expenseCategory.findMany({ where: { organizationId: ctx.organizationId, isActive: true }, orderBy: { name: "asc" }, select: { id: true, key: true, name: true } });
}

export type ExpenseFilter = { q?: string; status?: string; categoryId?: string; propertyId?: string; from?: Date; to?: Date };

function where(ctx: ActorContext, f: ExpenseFilter): Prisma.ExpenseWhereInput {
  return {
    AND: [
      scope(ctx),
      f.status && ["PENDING", "APPROVED", "REJECTED", "VOID"].includes(f.status) ? { status: f.status as "PENDING" } : {},
      f.categoryId ? { categoryId: f.categoryId } : {},
      f.propertyId === "none" ? { propertyId: null } : f.propertyId ? { propertyId: f.propertyId } : {},
      f.from || f.to ? { paidAt: { ...(f.from ? { gte: f.from } : {}), ...(f.to ? { lt: f.to } : {}) } } : {},
      f.q ? { OR: [{ title: { contains: f.q, mode: "insensitive" } }, { code: { contains: f.q, mode: "insensitive" } }, { vendor: { contains: f.q, mode: "insensitive" } }] } : {},
    ],
  };
}

const listSelect = {
  id: true, code: true, title: true, amount: true, paidAt: true, status: true, vendor: true, method: true,
  category: { select: { id: true, key: true, name: true } },
  property: { select: { id: true, name: true } }, unit: { select: { id: true, name: true } },
  maintenance: { select: { id: true, code: true } },
} satisfies Prisma.ExpenseSelect;

export async function listExpenses(ctx: ActorContext, f: ExpenseFilter = {}, page = 1, pageSize = 50) {
  assertCan(ctx, "expenses.view");
  const w = where(ctx, f);
  const [items, total, sum] = await Promise.all([
    db.expense.findMany({ where: w, orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }], skip: (page - 1) * pageSize, take: pageSize, select: listSelect }),
    db.expense.count({ where: w }),
    db.expense.aggregate({ where: { AND: [w, { status: "APPROVED" }] }, _sum: { amount: true } }),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / pageSize)), approvedSum: sum._sum.amount ?? 0 };
}

export async function exportExpenses(ctx: ActorContext, f: ExpenseFilter) {
  assertCan(ctx, "expenses.view");
  return db.expense.findMany({ where: where(ctx, f), orderBy: { paidAt: "desc" }, take: 10_000, select: { ...listSelect, description: true } });
}

const pct = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 100) : null);

/** Headline numbers and charts for Expenses Management (mockup 26). Only APPROVED expenses count as spent. */
export async function expenseStats(ctx: ActorContext) {
  assertCan(ctx, "expenses.view");
  const today = kigaliToday();
  const m = monthBounds(today);
  const prev = monthBounds(today, -1);
  const yStart = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
  const lyStart = new Date(Date.UTC(today.getUTCFullYear() - 1, 0, 1));
  const lySameDay = new Date(Date.UTC(today.getUTCFullYear() - 1, today.getUTCMonth(), today.getUTCDate() + 1));
  const sixStart = monthBounds(today, -5).start;
  const base = scope(ctx);
  const ok = { AND: [base, { status: "APPROVED" as const }] };
  const sum = (from: Date, to: Date) => db.expense.aggregate({ where: { AND: [ok, { paidAt: { gte: from, lt: to } }] }, _sum: { amount: true } }).then((r) => r._sum.amount ?? 0);
  const [thisMonth, lastMonth, ytd, lastYtd, pending, recent6, byCat, cats] = await Promise.all([
    sum(m.start, m.end), sum(prev.start, prev.end), sum(yStart, m.end), sum(lyStart, lySameDay),
    db.expense.aggregate({ where: { AND: [base, { status: "PENDING" }] }, _sum: { amount: true }, _count: true }),
    db.expense.findMany({ where: { AND: [ok, { paidAt: { gte: sixStart, lt: m.end } }] }, select: { paidAt: true, amount: true } }),
    db.expense.groupBy({ by: ["categoryId"], where: { AND: [ok, { paidAt: { gte: yStart, lt: m.end } }] }, _sum: { amount: true } }),
    db.expenseCategory.findMany({ where: { organizationId: ctx.organizationId }, select: { id: true, key: true, name: true } }),
  ]);
  const months = Array.from({ length: 6 }, (_, i) => {
    const b = monthBounds(today, i - 5);
    return { key: b.start.toISOString().slice(0, 7), label: b.start.toLocaleString("en-GB", { month: "short", timeZone: "UTC" }), amount: 0 };
  });
  for (const e of recent6) {
    const k = toDateOnly(e.paidAt).toISOString().slice(0, 7);
    const row = months.find((x) => x.key === k);
    if (row) row.amount += e.amount;
  }
  const catTotal = byCat.reduce((s, c) => s + (c._sum.amount ?? 0), 0);
  const categories = byCat
    .map((c) => ({ ...cats.find((x) => x.id === c.categoryId)!, amount: c._sum.amount ?? 0 }))
    .sort((a, b) => b.amount - a.amount)
    .map((c) => ({ ...c, share: catTotal ? Math.round((c.amount / catTotal) * 100) : 0 }));
  return {
    thisMonth, monthDelta: pct(thisMonth, lastMonth), lastMonth,
    ytd, ytdDelta: pct(ytd, lastYtd),
    pendingAmount: pending._sum.amount ?? 0, pendingCount: pending._count,
    months, categories, yearLabel: today.getUTCFullYear(),
  };
}

export async function getExpense(ctx: ActorContext, id: string) {
  assertCan(ctx, "expenses.view");
  const e = await db.expense.findFirst({
    where: { AND: [scope(ctx), { id }] },
    include: {
      category: true, property: { select: { id: true, name: true } }, unit: { select: { id: true, name: true } },
      maintenance: { select: { id: true, code: true, title: true } },
      documents: { orderBy: { createdAt: "asc" }, select: { id: true, storageKey: true, fileName: true, mimeType: true } },
    },
  });
  if (!e) throw new NotFoundError("Expense not found.");
  const ids = [e.recordedById, e.approvedById].filter((x): x is string => !!x);
  const users = ids.length ? await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true } }) : [];
  return { expense: e, recordedBy: users.find((u) => u.id === e.recordedById)?.fullName ?? null, approvedBy: users.find((u) => u.id === e.approvedById)?.fullName ?? null };
}

export async function expenseFormOptions(ctx: ActorContext) {
  const s = propertyScope(ctx);
  const [categories, properties, units, repairs] = await Promise.all([
    listCategories(ctx),
    db.property.findMany({ where: { organizationId: ctx.organizationId, status: "ACTIVE", ...(s.propertyId ? { id: s.propertyId } : {}) }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.unit.findMany({ where: { organizationId: ctx.organizationId, ...s, property: { status: "ACTIVE" } }, orderBy: { name: "asc" }, select: { id: true, name: true, propertyId: true } }),
    db.maintenanceRequest.findMany({ where: { organizationId: ctx.organizationId, ...s, status: { not: "REJECTED" } }, orderBy: { reportedAt: "desc" }, take: 100, select: { id: true, code: true, title: true, propertyId: true, unitId: true } }),
  ]);
  return { categories, properties, units, repairs };
}

export type ExpenseInput = {
  title: string; categoryId: string; amount: number; paidAt: Date; propertyId?: string | null; unitId?: string | null;
  maintenanceRequestId?: string | null; method?: PaymentMethod | null; vendor?: string | null; description?: string | null;
};

async function checkRefs(ctx: ActorContext, input: ExpenseInput) {
  const cat = await db.expenseCategory.findFirst({ where: { id: input.categoryId, organizationId: ctx.organizationId } });
  if (!cat) throw new DomainError("Choose a category.", "categoryId");
  if (input.propertyId) {
    if (!canSeeProperty(ctx, input.propertyId)) throw new DomainError("Choose one of your properties.", "propertyId");
    const p = await db.property.findFirst({ where: { id: input.propertyId, organizationId: ctx.organizationId }, select: { id: true } });
    if (!p) throw new DomainError("Choose a property.", "propertyId");
  } else if (ctx.propertyIds) {
    throw new DomainError("Choose the property this cost belongs to.", "propertyId");
  }
  if (input.unitId) {
    const u = await db.unit.findFirst({ where: { id: input.unitId, organizationId: ctx.organizationId, propertyId: input.propertyId ?? "" }, select: { id: true } });
    if (!u) throw new DomainError("That unit isn't in the chosen property.", "unitId");
  }
  if (input.maintenanceRequestId) {
    const m = await db.maintenanceRequest.findFirst({ where: { id: input.maintenanceRequestId, organizationId: ctx.organizationId }, select: { propertyId: true } });
    if (!m || (input.propertyId && m.propertyId !== input.propertyId)) throw new DomainError("That repair is for another property.", "maintenanceRequestId");
  }
  if (toDateOnly(input.paidAt) > kigaliToday()) throw new DomainError("The date can't be in the future.", "paidAt");
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new DomainError("Enter the amount.", "amount");
}

/** Record an expense. Approvers' expenses are approved at once; others wait for approval. */
export async function createExpense(ctx: ActorContext, input: ExpenseInput, receipt?: { url: string; name: string; type: string; size: number } | null) {
  assertCan(ctx, "expenses.record");
  await checkRefs(ctx, input);
  const approve = can(ctx, "expenses.approve");
  return db.$transaction(async (tx) => {
    const code = await nextCode(tx, ctx.organizationId, "expense", "EXP");
    const e = await tx.expense.create({
      data: {
        organizationId: ctx.organizationId, code, ...input, propertyId: input.propertyId ?? null, unitId: input.unitId ?? null, maintenanceRequestId: input.maintenanceRequestId ?? null,
        paidAt: toDateOnly(input.paidAt), status: approve ? "APPROVED" : "PENDING", recordedById: ctx.userId, approvedById: approve ? ctx.userId : null, approvedAt: approve ? new Date() : null,
      },
    });
    if (receipt) await tx.document.create({ data: receiptDoc(ctx, e.id, e.propertyId, receipt) });
    await audit(tx, ctx, { action: "expense.create", entityType: "Expense", entityId: e.id, after: e });
    if (!approve) await notifyPermission(tx, ctx, "expenses.approve", { type: "expense_pending", title: `Expense to approve: ${formatRWF(e.amount)}`, body: `${e.code} · ${e.title}`, link: `/expenses/${e.id}`, entityType: "Expense", entityId: e.id }, e.propertyId);
    return e;
  });
}

function receiptDoc(ctx: ActorContext, expenseId: string, propertyId: string | null, f: { url: string; name: string; type: string; size: number }) {
  return { organizationId: ctx.organizationId, category: "receipt", fileName: f.name.slice(0, 200) || "receipt", mimeType: f.type, sizeBytes: f.size, storageKey: f.url.replace(/^\/files\//, ""), expenseId, propertyId, uploadedById: ctx.userId };
}

/** Edit a pending expense (approved ones are locked; void and re-enter instead). */
export async function updateExpense(ctx: ActorContext, id: string, input: ExpenseInput, receipt?: { url: string; name: string; type: string; size: number } | null) {
  assertCan(ctx, "expenses.record");
  const { expense: before } = await getExpense(ctx, id);
  if (before.status !== "PENDING") throw new DomainError("Only pending expenses can be edited. Void it and record it again instead.");
  if (before.recordedById !== ctx.userId && !can(ctx, "expenses.approve")) throw new DomainError("Only the person who recorded it, or an approver, can edit it.");
  await checkRefs(ctx, input);
  return db.$transaction(async (tx) => {
    const after = await tx.expense.update({ where: { id }, data: { ...input, propertyId: input.propertyId ?? null, unitId: input.unitId ?? null, maintenanceRequestId: input.maintenanceRequestId ?? null, paidAt: toDateOnly(input.paidAt) } });
    if (receipt) await tx.document.create({ data: receiptDoc(ctx, id, after.propertyId, receipt) });
    await audit(tx, ctx, { action: "expense.update", entityType: "Expense", entityId: id, before, after });
    return after;
  });
}

export async function decideExpense(ctx: ActorContext, id: string, decision: "APPROVED" | "REJECTED" | "VOID", reason?: string | null) {
  assertCan(ctx, "expenses.approve");
  const { expense: e } = await getExpense(ctx, id);
  if (decision === "VOID" ? e.status !== "APPROVED" : e.status !== "PENDING") {
    throw new DomainError(decision === "VOID" ? "Only approved expenses can be voided." : "This expense has already been decided.");
  }
  if (decision !== "APPROVED" && !reason?.trim()) throw new DomainError("Give a reason.", "reason");
  return db.$transaction(async (tx) => {
    // approvedBy/approvedAt record who decided (approved or rejected); a void keeps the original approver and the audit log says who voided.
    const changed = await tx.expense.updateMany({
      where: { id, status: e.status },
      data: { status: decision, ...(decision === "VOID" ? { rejectedReason: reason } : { approvedById: ctx.userId, approvedAt: new Date(), ...(decision === "REJECTED" ? { rejectedReason: reason } : {}) }) },
    });
    if (!changed.count) throw new DomainError("Someone else just decided this expense. Reload the page.");
    const after = await tx.expense.findUniqueOrThrow({ where: { id } });
    await audit(tx, ctx, { action: `expense.${decision.toLowerCase()}`, entityType: "Expense", entityId: id, before: { status: e.status }, after: { status: decision, reason: reason ?? null } });
    if (decision !== "VOID") await notifyUsers(tx, ctx.organizationId, [e.recordedById].filter((x): x is string => !!x), { type: "expense_decided", title: `Expense ${decision === "APPROVED" ? "approved" : "rejected"}: ${e.title}`, body: `${e.code} · ${formatRWF(e.amount)}${reason ? ` · ${reason}` : ""}`, link: `/expenses/${id}`, entityType: "Expense", entityId: id }, ctx.userId);
    return after;
  });
}
