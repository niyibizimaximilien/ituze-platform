import "server-only";
import { db } from "../db/client";
import { audit } from "../audit";
import { nextCode } from "../sequence";
import { assertCan, can, canSeeProperty, DomainError, NotFoundError, type ActorContext } from "../auth/context";
import { buildSchedule, scheduleStatus, addMonthsClamped, toDateOnly } from "../domain/rent";
import { addDays, daysBetween, kigaliToday } from "@/lib/dates";
import { balanceDue, nextOpen, OPEN_SCHEDULE } from "./rent-ledger";
import { syncLeaseStatuses } from "./leases";

export type TenantTab = "all" | "active" | "new";
export const NEW_TENANT_DAYS = 30;

/** Staff limited to some properties see tenants with a lease there, plus prospects they registered. */
export function tenantScope(ctx: ActorContext) {
  if (!ctx.propertyIds) return {};
  return { OR: [{ leases: { some: { propertyId: { in: [...ctx.propertyIds] } } } }, { leases: { none: {} }, createdById: ctx.userId }] };
}

export type RentState =
  | { kind: "overdue"; amount: number; days: number }
  | { kind: "due_today"; amount: number }
  | { kind: "due_in"; amount: number; days: number }
  | { kind: "paid" }
  | { kind: "no_lease" };

/** One-line rent position for lists: overdue / due today / due in N days / paid. */
export function rentState(rows: { dueDate: Date; amountDue: number; amountPaid: number; graceDays: number }[] | null, today: Date): RentState {
  if (!rows) return { kind: "no_lease" };
  const next = nextOpen(rows);
  if (!next) return { kind: "paid" };
  const days = daysBetween(today, next.dueDate);
  const owing = balanceDue(rows, today);
  if (days < 0) return { kind: "overdue", amount: owing, days: -days };
  if (days === 0) return { kind: "due_today", amount: owing };
  if (days <= 7) return { kind: "due_in", amount: next.amountDue - next.amountPaid, days };
  return { kind: "paid" };
}

export async function listTenants(ctx: ActorContext, opts: { tab?: TenantTab; q?: string } = {}) {
  assertCan(ctx, "tenants.view");
  await syncLeaseStatuses(ctx.organizationId);
  const today = kigaliToday();
  const since = addDays(today, -NEW_TENANT_DAYS);
  const base = { organizationId: ctx.organizationId, status: { not: "BLOCKED" as const }, ...tenantScope(ctx) };
  const search = opts.q
    ? { OR: [{ fullName: { contains: opts.q, mode: "insensitive" as const } }, { phone: { contains: opts.q.replace(/\s/g, "") } }, { code: { contains: opts.q, mode: "insensitive" as const } }] }
    : {};
  const tabWhere = opts.tab === "active" ? { status: "ACTIVE" as const } : opts.tab === "new" ? { createdAt: { gte: since } } : {};
  const [tenants, all, active, fresh] = await Promise.all([
    db.tenant.findMany({
      where: { AND: [base, search, tabWhere] },
      orderBy: [{ status: "asc" }, { fullName: "asc" }],
      take: 500,
      select: {
        id: true, code: true, fullName: true, phone: true, photoUrl: true, status: true, createdAt: true,
        leases: {
          where: { status: "ACTIVE" },
          orderBy: { startDate: "asc" },
          take: 1,
          select: {
            id: true, rentAmount: true, endDate: true, gracePeriodDays: true,
            unit: { select: { id: true, name: true } }, property: { select: { id: true, name: true } },
            schedules: { where: { ...OPEN_SCHEDULE, dueDate: { lte: addDays(today, 40) } }, select: { dueDate: true, amountDue: true, amountPaid: true } },
          },
        },
      },
    }),
    db.tenant.count({ where: base }),
    db.tenant.count({ where: { ...base, status: "ACTIVE" } }),
    db.tenant.count({ where: { ...base, createdAt: { gte: since } } }),
  ]);
  return {
    counts: { all, active, new: fresh },
    tenants: tenants.map((t) => {
      const lease = t.leases[0] ?? null;
      return {
        ...t,
        lease,
        rent: rentState(lease ? lease.schedules.map((s) => ({ ...s, graceDays: lease.gracePeriodDays })) : null, today),
      };
    }),
  };
}

export async function getTenant(ctx: ActorContext, id: string) {
  assertCan(ctx, "tenants.view");
  const tenant = await db.tenant.findFirst({
    where: { id, organizationId: ctx.organizationId, ...tenantScope(ctx) },
    include: {
      leases: {
        orderBy: { startDate: "desc" },
        select: {
          id: true, code: true, status: true, startDate: true, endDate: true, rentAmount: true, depositAmount: true, gracePeriodDays: true,
          unit: { select: { id: true, name: true } }, property: { select: { id: true, name: true } },
        },
      },
    },
  });
  if (!tenant) throw new NotFoundError("Tenant not found.");
  const today = kigaliToday();
  const [schedules, payments, maintenance] = await Promise.all([
    db.rentSchedule.findMany({
      where: { organizationId: ctx.organizationId, ...OPEN_SCHEDULE, lease: { tenantId: id } },
      orderBy: { dueDate: "asc" },
      select: { dueDate: true, amountDue: true, amountPaid: true, lease: { select: { gracePeriodDays: true } } },
    }),
    db.payment.findMany({
      where: { organizationId: ctx.organizationId, tenantId: id },
      orderBy: { paidAt: "desc" },
      take: 10,
      select: { id: true, reference: true, amount: true, method: true, paidAt: true, status: true },
    }),
    db.maintenanceRequest.findMany({
      where: { organizationId: ctx.organizationId, tenantId: id },
      orderBy: { reportedAt: "desc" },
      take: 5,
      select: { id: true, title: true, status: true, reportedAt: true },
    }),
  ]);
  const rows = schedules.map((s) => ({ ...s, graceDays: s.lease.gracePeriodDays }));
  // The running lease; a renewal waiting to start is also ACTIVE but starts later.
  const activeLease = [...tenant.leases].reverse().find((l) => l.status === "ACTIVE") ?? null;
  const next = nextOpen(rows);
  return {
    tenant: {
      ...tenant,
      nationalIdNumber: can(ctx, "tenants.view_sensitive") ? tenant.nationalIdNumber : maskId(tenant.nationalIdNumber),
    },
    activeLease,
    outstanding: balanceDue(rows, today),
    nextDue: next ? { dueDate: next.dueDate, amount: next.amountDue - next.amountPaid, overdue: scheduleStatus(next, today, next.graceDays) === "OVERDUE" } : null,
    latestPayment: payments.find((p) => p.status === "COMPLETED") ?? null,
    payments,
    maintenance,
    daysLeft: activeLease ? Math.max(0, daysBetween(today, activeLease.endDate)) : null,
  };
}

function maskId(id: string | null) {
  if (!id) return null;
  return id.length <= 4 ? "••••" : `${"•".repeat(Math.max(4, id.length - 4))}${id.slice(-4)}`;
}

export type TenantInput = {
  fullName: string;
  phone: string; // normalised
  email?: string | null;
  nationalIdNumber?: string | null;
  occupation?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  notes?: string | null;
  photoUrl?: string | null;
};

export type Tenancy = { unitId: string; moveInDate: Date; rentAmount: number; leaseEndDate?: Date | null; depositAmount?: number };

async function assertUnique(ctx: ActorContext, input: TenantInput, excludeId?: string) {
  const not = excludeId ? { id: { not: excludeId } } : {};
  const [byPhone, byId] = await Promise.all([
    db.tenant.findFirst({ where: { organizationId: ctx.organizationId, phone: input.phone, ...not }, select: { fullName: true } }),
    input.nationalIdNumber
      ? db.tenant.findFirst({ where: { organizationId: ctx.organizationId, nationalIdNumber: input.nationalIdNumber, ...not }, select: { fullName: true } })
      : null,
  ]);
  if (byPhone) throw new DomainError(`${byPhone.fullName} is already registered with this phone number.`, "phone");
  if (byId) throw new DomainError(`${byId.fullName} is already registered with this national ID.`, "nationalIdNumber");
}

/**
 * Register a tenant (Add Tenant). With a unit, this also creates the active
 * lease from the move-in date (12 months unless an end date is given), its
 * rent schedule, and marks the unit occupied, all in one transaction.
 */
export async function createTenant(ctx: ActorContext, input: TenantInput, tenancy?: Tenancy) {
  assertCan(ctx, "tenants.manage");
  if (tenancy) assertCan(ctx, "leases.manage");
  await assertUnique(ctx, input);

  let unit: { id: string; propertyId: string; status: string } | null = null;
  let periods: ReturnType<typeof buildSchedule> = [];
  let start: Date | null = null;
  let end: Date | null = null;
  if (tenancy) {
    unit = await db.unit.findFirst({ where: { id: tenancy.unitId, organizationId: ctx.organizationId }, select: { id: true, propertyId: true, status: true } });
    if (!unit || !canSeeProperty(ctx, unit.propertyId)) throw new DomainError("Choose a unit from the list.", "unitId");
    if (unit.status !== "AVAILABLE" && unit.status !== "RESERVED") throw new DomainError("That unit isn't free. Pick a vacant or reserved unit.", "unitId");
    start = toDateOnly(tenancy.moveInDate);
    end = tenancy.leaseEndDate ? toDateOnly(tenancy.leaseEndDate) : addDays(addMonthsClamped(start, 12), -1);
    if (end <= start) throw new DomainError("The lease end date must be after the move-in date.", "leaseEndDate");
    periods = buildSchedule({ startDate: start, endDate: end, rentAmount: tenancy.rentAmount, frequency: "MONTHLY" });
  }
  const today = kigaliToday();

  try {
    return await db.$transaction(async (tx) => {
      const code = await nextCode(tx, ctx.organizationId, "tenant", "TEN");
      const tenant = await tx.tenant.create({
        data: { organizationId: ctx.organizationId, code, createdById: ctx.userId, status: tenancy ? "ACTIVE" : "PROSPECT", ...input },
      });
      await audit(tx, ctx, { action: "tenant.create", entityType: "Tenant", entityId: tenant.id, after: { ...tenant, nationalIdNumber: tenant.nationalIdNumber ? "(set)" : null } });
      if (tenancy && unit && start && end) {
        const leaseCode = await nextCode(tx, ctx.organizationId, "lease", "LSE");
        const lease = await tx.lease.create({
          data: {
            organizationId: ctx.organizationId, code: leaseCode, tenantId: tenant.id, unitId: unit.id, propertyId: unit.propertyId,
            startDate: start, endDate: end, moveInDate: start, rentAmount: tenancy.rentAmount, depositAmount: tenancy.depositAmount ?? 0,
            depositStatus: tenancy.depositAmount ? "HELD" : "NONE", status: "ACTIVE", activatedAt: new Date(), approvedById: ctx.userId, createdById: ctx.userId,
          },
        });
        await tx.rentSchedule.createMany({
          data: periods.map((p) => ({ organizationId: ctx.organizationId, leaseId: lease.id, ...p, status: scheduleStatus({ ...p, amountPaid: 0 }, today, lease.gracePeriodDays) })),
        });
        await tx.unit.update({ where: { id: unit.id }, data: { status: "OCCUPIED" } });
        await audit(tx, ctx, { action: "lease.create", entityType: "Lease", entityId: lease.id, after: lease });
      }
      return tenant;
    }, { timeout: 30_000, maxWait: 10_000 });
  } catch (e) {
    if (e instanceof Error && /lease_no_overlap_per_unit/.test(e.message)) throw new DomainError("That unit already has a lease for those dates.", "unitId");
    throw e;
  }
}

export async function updateTenant(ctx: ActorContext, id: string, input: TenantInput) {
  assertCan(ctx, "tenants.manage");
  const before = await db.tenant.findFirst({ where: { id, organizationId: ctx.organizationId, ...tenantScope(ctx) } });
  if (!before) throw new NotFoundError("Tenant not found.");
  // Roles that can't see full ID numbers can't overwrite them either.
  const data = can(ctx, "tenants.view_sensitive") ? input : { ...input, nationalIdNumber: before.nationalIdNumber };
  await assertUnique(ctx, data, id);
  return db.$transaction(async (tx) => {
    const after = await tx.tenant.update({ where: { id }, data: { ...data, photoUrl: data.photoUrl === undefined ? before.photoUrl : data.photoUrl } });
    await audit(tx, ctx, { action: "tenant.update", entityType: "Tenant", entityId: id, before: { ...before, nationalIdNumber: undefined }, after: { ...after, nationalIdNumber: undefined } });
    return { before, after };
  });
}
