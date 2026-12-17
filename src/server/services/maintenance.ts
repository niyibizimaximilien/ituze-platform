import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db/client";
import { audit } from "../audit";
import { nextCode } from "../sequence";
import { assertCan, can, canSeeProperty, DomainError, ForbiddenError, NotFoundError, propertyScope, type ActorContext } from "../auth/context";
import { toDateOnly } from "../domain/rent";
import { kigaliToday } from "@/lib/dates";
import { notifyPermission, notifyTenant, notifyUsers } from "./notifications";
import { formatRWF } from "@/lib/format";

type Tx = Prisma.TransactionClient;

export const CATEGORIES = ["plumbing", "electrical", "hvac", "locks", "appliance", "structural", "cleaning", "pest", "painting", "other"] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABELS: Record<Category, string> = {
  plumbing: "Plumbing", electrical: "Electrical", hvac: "Air conditioning", locks: "Doors & locks", appliance: "Appliance",
  structural: "Walls, roof & floors", cleaning: "Cleaning", pest: "Pest control", painting: "Painting", other: "Other",
};
export const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export type Priority = (typeof PRIORITIES)[number];
export type MStatus = "SUBMITTED" | "PENDING_REVIEW" | "APPROVED" | "ASSIGNED" | "IN_PROGRESS" | "COMPLETED" | "REJECTED";

/** Tabs as the mockups group them: Open (waiting for someone), In Progress (a technician has it), Done. */
export type MaintTab = "all" | "open" | "progress" | "done";
export const TAB_STATUSES: Record<Exclude<MaintTab, "all">, MStatus[]> = {
  open: ["SUBMITTED", "PENDING_REVIEW", "APPROVED"],
  progress: ["ASSIGNED", "IN_PROGRESS"],
  done: ["COMPLETED", "REJECTED"],
};

/** Allowed moves. Assigning has its own action; completing records the cost. */
const NEXT: Record<MStatus, MStatus[]> = {
  SUBMITTED: ["APPROVED", "REJECTED", "IN_PROGRESS"],
  PENDING_REVIEW: ["APPROVED", "REJECTED"],
  APPROVED: ["IN_PROGRESS", "REJECTED"],
  ASSIGNED: ["IN_PROGRESS", "COMPLETED"],
  IN_PROGRESS: ["COMPLETED"],
  COMPLETED: ["IN_PROGRESS"], // reopen if the fix didn't hold
  REJECTED: ["SUBMITTED"], // reconsider
};
export function nextStatuses(s: MStatus) {
  return NEXT[s];
}

function scopeWhere(ctx: ActorContext): Prisma.MaintenanceRequestWhereInput {
  const base: Prisma.MaintenanceRequestWhereInput = { organizationId: ctx.organizationId, ...propertyScope(ctx) };
  // Technicians without the full view only see jobs assigned to them.
  if (!can(ctx, "maintenance.view") && can(ctx, "maintenance.work")) {
    return { ...base, assignments: { some: { membershipId: ctx.membershipId, endedAt: null } } };
  }
  return base;
}

function canSeeJobs(ctx: ActorContext) {
  if (!can(ctx, "maintenance.view") && !can(ctx, "maintenance.work")) throw new ForbiddenError();
}

// ── Reading ──

export async function listRequests(ctx: ActorContext, opts: { tab?: MaintTab; q?: string; propertyId?: string; priority?: string } = {}) {
  canSeeJobs(ctx);
  const base = scopeWhere(ctx);
  const tab = opts.tab ?? "all";
  const where: Prisma.MaintenanceRequestWhereInput = {
    AND: [
      base,
      tab === "all" ? {} : { status: { in: TAB_STATUSES[tab] } },
      opts.propertyId ? { propertyId: opts.propertyId } : {},
      opts.priority && (PRIORITIES as readonly string[]).includes(opts.priority) ? { priority: opts.priority as Priority } : {},
      opts.q ? { OR: [
        { title: { contains: opts.q, mode: "insensitive" } }, { code: { contains: opts.q, mode: "insensitive" } },
        { unit: { name: { contains: opts.q, mode: "insensitive" } } }, { property: { name: { contains: opts.q, mode: "insensitive" } } },
        { tenant: { fullName: { contains: opts.q, mode: "insensitive" } } },
      ] } : {},
    ],
  };
  const [rows, all, open, progress, done] = await Promise.all([
    db.maintenanceRequest.findMany({
      where,
      orderBy: [{ reportedAt: "desc" }],
      take: 300,
      select: {
        id: true, code: true, title: true, description: true, category: true, priority: true, status: true, reportedAt: true, completedAt: true, estimatedCost: true, actualCost: true,
        property: { select: { id: true, name: true } }, unit: { select: { id: true, name: true } },
        tenant: { select: { id: true, fullName: true, photoUrl: true } },
        assignments: { where: { endedAt: null }, take: 1, select: { membership: { select: { user: { select: { fullName: true, avatarUrl: true } } } } } },
      },
    }),
    db.maintenanceRequest.count({ where: base }),
    db.maintenanceRequest.count({ where: { AND: [base, { status: { in: TAB_STATUSES.open } }] } }),
    db.maintenanceRequest.count({ where: { AND: [base, { status: { in: TAB_STATUSES.progress } }] } }),
    db.maintenanceRequest.count({ where: { AND: [base, { status: { in: TAB_STATUSES.done } }] } }),
  ]);
  const completed = await db.maintenanceRequest.count({ where: { AND: [base, { status: "COMPLETED" }] } });
  return {
    rows: rows.map((r) => ({ ...r, technician: r.assignments[0]?.membership.user ?? null })),
    counts: { all, open, progress, done, completed },
  };
}

export async function getRequest(ctx: ActorContext, id: string) {
  canSeeJobs(ctx);
  const r = await db.maintenanceRequest.findFirst({
    where: { AND: [scopeWhere(ctx), { id }] },
    include: {
      property: { select: { id: true, name: true, address: true } },
      unit: { select: { id: true, name: true } },
      tenant: { select: { id: true, fullName: true, phone: true, photoUrl: true } },
      assignments: { orderBy: { assignedAt: "desc" }, include: { membership: { select: { id: true, title: true, user: { select: { fullName: true, phone: true, avatarUrl: true } } } } } },
      updates: { orderBy: { createdAt: "asc" } },
      expenses: { select: { id: true, code: true, amount: true, status: true, paidAt: true } },
      documents: { where: { category: "photo" }, orderBy: { createdAt: "asc" }, select: { id: true, storageKey: true, fileName: true } },
    },
  });
  if (!r) throw new NotFoundError("Request not found.");
  const actorIds = [...new Set([r.reportedById, ...r.updates.map((u) => u.actorId)].filter((x): x is string => !!x))];
  const users = actorIds.length ? await db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, fullName: true } }) : [];
  const name = (id: string | null) => users.find((u) => u.id === id)?.fullName ?? null;
  const current = r.assignments.find((a) => !a.endedAt) ?? null;
  return {
    request: r,
    technician: current ? { membershipId: current.membership.id, ...current.membership.user, title: current.membership.title, since: current.assignedAt } : null,
    reportedBy: name(r.reportedById),
    timeline: r.updates.map((u) => ({ ...u, by: name(u.actorId) })),
    isMine: current?.membership.id === ctx.membershipId,
  };
}

/** Active staff who can work on repairs (their role has maintenance.work). */
export async function listTechnicians(ctx: ActorContext) {
  const rows = await db.membership.findMany({
    where: { organizationId: ctx.organizationId, status: "ACTIVE", role: { key: { not: "tenant" }, permissions: { some: { permissionKey: "maintenance.work" } } } },
    orderBy: { user: { fullName: "asc" } },
    select: { id: true, title: true, userId: true, user: { select: { fullName: true, phone: true } }, _count: { select: { maintenanceAssignments: { where: { endedAt: null, request: { status: { in: ["ASSIGNED", "IN_PROGRESS"] } } } } } } },
  });
  return rows.map((m) => ({ id: m.id, userId: m.userId, name: m.user.fullName, title: m.title, phone: m.user.phone, openJobs: m._count.maintenanceAssignments }));
}

/** Units (with their current tenant) a request can be raised for. */
export async function requestFormOptions(ctx: ActorContext) {
  const units = await db.unit.findMany({
    where: { organizationId: ctx.organizationId, ...propertyScope(ctx), property: { status: "ACTIVE" } },
    orderBy: [{ property: { name: "asc" } }, { name: "asc" }],
    select: { id: true, name: true, propertyId: true, property: { select: { name: true } }, leases: { where: { status: "ACTIVE" }, orderBy: { startDate: "asc" }, take: 1, select: { tenant: { select: { id: true, fullName: true } } } } },
  });
  const properties = await db.property.findMany({ where: { organizationId: ctx.organizationId, ...propertyScope(ctx).propertyId ? { id: propertyScope(ctx).propertyId } : {}, status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  return { properties, units: units.map((u) => ({ id: u.id, name: u.name, propertyId: u.propertyId, property: u.property.name, tenant: u.leases[0]?.tenant ?? null })) };
}

// ── Writing ──

async function log(tx: Tx, ctx: ActorContext, requestId: string, from: MStatus | null, to: MStatus, note?: string | null) {
  await tx.maintenanceUpdate.create({ data: { requestId, fromStatus: from, toStatus: to, note: note ?? null, actorId: ctx.userId } });
}

export type RequestInput = { propertyId: string; unitId?: string | null; title: string; description?: string | null; category: Category; priority: Priority; estimatedCost?: number | null };

export async function createRequest(ctx: ActorContext, input: RequestInput, photos: { url: string; name: string; type: string; size: number }[] = []) {
  assertCan(ctx, "maintenance.create");
  if (!canSeeProperty(ctx, input.propertyId)) throw new DomainError("Choose one of your properties.", "propertyId");
  const property = await db.property.findFirst({ where: { id: input.propertyId, organizationId: ctx.organizationId }, select: { id: true } });
  if (!property) throw new DomainError("Choose a property.", "propertyId");
  let tenantId: string | null = null;
  if (input.unitId) {
    const unit = await db.unit.findFirst({
      where: { id: input.unitId, propertyId: property.id, organizationId: ctx.organizationId },
      select: { id: true, leases: { where: { status: "ACTIVE" }, orderBy: { startDate: "asc" }, take: 1, select: { tenantId: true } } },
    });
    if (!unit) throw new DomainError("That unit isn't in this property.", "unitId");
    tenantId = unit.leases[0]?.tenantId ?? null;
  }
  return db.$transaction(async (tx) => {
    const code = await nextCode(tx, ctx.organizationId, "maintenance", "MR");
    const r = await tx.maintenanceRequest.create({
      data: {
        organizationId: ctx.organizationId, code, propertyId: property.id, unitId: input.unitId ?? null, tenantId, title: input.title, description: input.description ?? null,
        category: input.category, priority: input.priority, estimatedCost: input.estimatedCost ?? null, status: "SUBMITTED", reportedById: ctx.userId,
      },
    });
    await log(tx, ctx, r.id, null, "SUBMITTED", input.description);
    if (photos.length) await tx.document.createMany({ data: photos.map((p) => photoDoc(ctx, r.id, p)) });
    await audit(tx, ctx, { action: "maintenance.create", entityType: "MaintenanceRequest", entityId: r.id, after: { ...r, photos: photos.length } });
    await notifyPermission(tx, ctx, "maintenance.assign", { type: "maintenance_new", title: `New repair: ${r.title}`, body: `${r.code} · ${input.priority.toLowerCase()} priority`, link: `/maintenance/${r.id}`, entityType: "MaintenanceRequest", entityId: r.id }, r.propertyId);
    return r;
  });
}

function photoDoc(ctx: ActorContext, requestId: string, p: { url: string; name: string; type: string; size: number }) {
  return { organizationId: ctx.organizationId, category: "photo", fileName: p.name.slice(0, 200) || "photo", mimeType: p.type, sizeBytes: p.size, storageKey: p.url.replace(/^\/files\//, ""), maintenanceRequestId: requestId, uploadedById: ctx.userId };
}

export async function addPhotos(ctx: ActorContext, id: string, photos: { url: string; name: string; type: string; size: number }[]) {
  const { request, isMine } = await getRequest(ctx, id);
  if (!can(ctx, "maintenance.assign") && !isMine && !can(ctx, "maintenance.create")) throw new ForbiddenError();
  if (request.documents.length + photos.length > 8) throw new DomainError("A request can hold up to 8 photos.", "photos");
  await db.$transaction(async (tx) => {
    await tx.document.createMany({ data: photos.map((p) => photoDoc(ctx, id, p)) });
    await audit(tx, ctx, { action: "maintenance.photos", entityType: "MaintenanceRequest", entityId: id, after: { added: photos.length } });
  });
}

/** Give the job to a technician (or move it to another). Approves it on the way if it was still open. */
export async function assignTechnician(ctx: ActorContext, id: string, membershipId: string, note?: string | null) {
  assertCan(ctx, "maintenance.assign");
  const { request: r } = await getRequest(ctx, id);
  if (r.status === "COMPLETED" || r.status === "REJECTED") throw new DomainError("Reopen the request before assigning it.");
  const techs = await listTechnicians(ctx);
  if (!techs.some((t) => t.id === membershipId)) throw new DomainError("Choose a technician from the list.", "membershipId");
  return db.$transaction(async (tx) => {
    await tx.maintenanceAssignment.updateMany({ where: { requestId: id, endedAt: null }, data: { endedAt: new Date() } });
    await tx.maintenanceAssignment.create({ data: { requestId: id, membershipId, assignedById: ctx.userId, note: note ?? null } });
    const to: MStatus = r.status === "IN_PROGRESS" ? "IN_PROGRESS" : "ASSIGNED";
    const after = await tx.maintenanceRequest.update({ where: { id }, data: { status: to } });
    const tech = techs.find((t) => t.id === membershipId)!;
    await log(tx, ctx, id, r.status, to, `Assigned to ${tech.name}${note ? `: ${note}` : ""}`);
    await audit(tx, ctx, { action: "maintenance.assign", entityType: "MaintenanceRequest", entityId: id, before: { status: r.status }, after: { status: to, membershipId } });
    await notifyUsers(tx, ctx.organizationId, [tech.userId], { type: "maintenance_assigned", title: `Job assigned to you: ${r.title}`, body: `${r.code} · ${r.property.name}${r.unit ? ` · ${r.unit.name}` : ""}`, link: `/maintenance/${id}`, entityType: "MaintenanceRequest", entityId: id }, ctx.userId);
    await notifyTenant(tx, ctx.organizationId, r.tenantId, { type: "repair_update", title: `A technician is on your repair: ${r.title}`, body: `${r.code} · ${tech.name}`, link: `/portal/repairs/${id}`, entityType: "MaintenanceRequest", entityId: id }, ctx.userId);
    return after;
  });
}

/**
 * Move a request along its status flow. Completing needs the final cost;
 * with `recordExpense`, the cost is also booked as a Repairs & Maintenance
 * expense linked to the request (approved straight away for approvers).
 */
export async function updateStatus(
  ctx: ActorContext,
  id: string,
  input: { to: MStatus; note?: string | null; actualCost?: number | null; rejectedReason?: string | null; recordExpense?: boolean; vendor?: string | null },
) {
  const { request: r, isMine } = await getRequest(ctx, id);
  const from = r.status as MStatus;
  const manager = can(ctx, "maintenance.assign");
  const worker = isMine && can(ctx, "maintenance.work");
  if (!manager && !worker) throw new ForbiddenError("Only a manager or the assigned technician can update this request.");
  if (!NEXT[from].includes(input.to)) throw new DomainError(`A request that is ${from.toLowerCase().replace("_", " ")} can't move to ${input.to.toLowerCase().replace("_", " ")}.`, "to");
  if ((input.to === "APPROVED" || input.to === "REJECTED" || input.to === "SUBMITTED") && !manager) throw new ForbiddenError("Only a manager can approve, reject or reopen requests.");
  if (input.to === "REJECTED" && !input.rejectedReason?.trim()) throw new DomainError("Say why the request is rejected.", "rejectedReason");
  if (input.to === "COMPLETED" && (input.actualCost == null || input.actualCost < 0)) throw new DomainError("Enter what the repair cost (0 if nothing).", "actualCost");
  if (input.recordExpense && input.to === "COMPLETED") assertCan(ctx, "expenses.record");

  return db.$transaction(async (tx) => {
    // Guard on the status we checked, so two people updating at once can't both win.
    const changed = await tx.maintenanceRequest.updateMany({
      where: { id, status: from },
      data: {
        status: input.to,
        ...(input.to === "COMPLETED" ? { actualCost: input.actualCost, completedAt: new Date(), completedById: ctx.userId } : {}),
        ...(input.to === "IN_PROGRESS" && from === "COMPLETED" ? { completedAt: null, completedById: null } : {}),
        ...(input.to === "REJECTED" ? { rejectedReason: input.rejectedReason } : {}),
        ...(input.to === "SUBMITTED" ? { rejectedReason: null } : {}),
      },
    });
    if (!changed.count) throw new DomainError("Someone else just updated this request. Reload the page and try again.");
    const after = await tx.maintenanceRequest.findUniqueOrThrow({ where: { id } });
    await log(tx, ctx, id, from, input.to, input.to === "REJECTED" ? input.rejectedReason : input.note);
    let expenseId: string | null = null;
    if (input.to === "COMPLETED" && input.recordExpense && input.actualCost && input.actualCost > 0 && r.expenses.length === 0) {
      const cat = await ensureCategory(tx, ctx.organizationId, "maintenance", "Repairs & Maintenance");
      const approve = can(ctx, "expenses.approve");
      const code = await nextCode(tx, ctx.organizationId, "expense", "EXP");
      const e = await tx.expense.create({
        data: {
          organizationId: ctx.organizationId, code, title: r.title, categoryId: cat, propertyId: r.propertyId, unitId: r.unitId, maintenanceRequestId: r.id,
          amount: input.actualCost, paidAt: kigaliToday(), vendor: input.vendor ?? null, description: `Repair ${r.code}`, status: approve ? "APPROVED" : "PENDING",
          recordedById: ctx.userId, approvedById: approve ? ctx.userId : null, approvedAt: approve ? new Date() : null,
        },
      });
      expenseId = e.id;
    }
    await audit(tx, ctx, { action: "maintenance.status", entityType: "MaintenanceRequest", entityId: id, before: { status: from }, after: { status: input.to, actualCost: input.actualCost ?? null, expenseId } });
    const tenantNote: Partial<Record<MStatus, string>> = {
      APPROVED: "Your repair request was approved", IN_PROGRESS: "Work started on your repair", COMPLETED: "Your repair is done",
      REJECTED: "Your repair request was turned down", SUBMITTED: "Your repair request was reopened",
    };
    if (tenantNote[input.to]) await notifyTenant(tx, ctx.organizationId, r.tenantId, { type: "repair_update", title: `${tenantNote[input.to]}: ${r.title}`, body: input.to === "REJECTED" ? input.rejectedReason ?? r.code : r.code, link: `/portal/repairs/${id}`, entityType: "MaintenanceRequest", entityId: id }, ctx.userId);
    if (input.to === "COMPLETED") await notifyPermission(tx, ctx, "maintenance.assign", { type: "maintenance_done", title: `Repair completed: ${r.title}`, body: `${r.code}${input.actualCost ? ` · ${formatRWF(input.actualCost)}` : ""}`, link: `/maintenance/${id}`, entityType: "MaintenanceRequest", entityId: id }, r.propertyId);
    if (expenseId && !can(ctx, "expenses.approve")) await notifyPermission(tx, ctx, "expenses.approve", { type: "expense_pending", title: `Expense to approve: ${formatRWF(input.actualCost!)}`, body: `Repair ${r.code} · ${r.title}`, link: `/expenses/${expenseId}`, entityType: "Expense", entityId: expenseId }, r.propertyId);
    return after;
  });
}

export async function ensureCategory(tx: Tx, organizationId: string, key: string, name: string) {
  const c = await tx.expenseCategory.upsert({ where: { organizationId_key: { organizationId, key } }, update: {}, create: { organizationId, key, name } });
  return c.id;
}

/** Costs and turnaround for a property or unit's repair history. */
export function repairStats(rows: { status: string; reportedAt: Date; completedAt: Date | null; actualCost: number | null }[]) {
  const done = rows.filter((r) => r.status === "COMPLETED" && r.completedAt);
  const days = done.map((r) => (r.completedAt!.getTime() - r.reportedAt.getTime()) / 86_400_000);
  return {
    total: rows.length,
    completed: done.length,
    cost: done.reduce((s, r) => s + (r.actualCost ?? 0), 0),
    avgDays: days.length ? Math.round((days.reduce((a, b) => a + b, 0) / days.length) * 10) / 10 : null,
  };
}

export const todayStr = () => toDateOnly(kigaliToday()).toISOString().slice(0, 10);
