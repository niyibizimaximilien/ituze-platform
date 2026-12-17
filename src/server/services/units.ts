import "server-only";
import { db } from "../db/client";
import { audit } from "../audit";
import { nextCode } from "../sequence";
import { assertCan, canSeeProperty, DomainError, NotFoundError, propertyScope, type ActorContext } from "../auth/context";
import { addDays, kigaliToday } from "@/lib/dates";
import { balanceDue, liveStatus, OPEN_SCHEDULE } from "./rent-ledger";
import { syncLeaseStatuses } from "./leases";

export const MANUAL_UNIT_STATUSES = ["AVAILABLE", "RESERVED", "UNDER_MAINTENANCE", "INACTIVE"] as const;
export type ManualUnitStatus = (typeof MANUAL_UNIT_STATUSES)[number];
const UNIT_STATUSES = ["AVAILABLE", "OCCUPIED", "RESERVED", "UNDER_MAINTENANCE", "INACTIVE"] as const;
export type UnitStatusValue = (typeof UNIT_STATUSES)[number];

export function isUnitStatus(s: string | undefined): s is UnitStatusValue {
  return !!s && (UNIT_STATUSES as readonly string[]).includes(s);
}

export async function listUnits(ctx: ActorContext, opts: { propertyId?: string; status?: UnitStatusValue; q?: string } = {}) {
  assertCan(ctx, "units.view");
  await syncLeaseStatuses(ctx.organizationId);
  if (opts.propertyId && !canSeeProperty(ctx, opts.propertyId)) throw new NotFoundError("Property not found.");
  const base = {
    organizationId: ctx.organizationId,
    ...propertyScope(ctx),
    ...(opts.propertyId ? { propertyId: opts.propertyId } : {}),
    property: { status: { not: "ARCHIVED" as const } },
  };
  const [units, groups] = await Promise.all([
    db.unit.findMany({
      where: {
        ...base,
        ...(opts.status ? { status: opts.status } : { status: { not: "INACTIVE" as const } }),
        ...(opts.q ? { OR: [{ name: { contains: opts.q, mode: "insensitive" as const } }, { code: { contains: opts.q, mode: "insensitive" as const } }] } : {}),
      },
      orderBy: [{ property: { name: "asc" } }, { name: "asc" }],
      select: {
        id: true, code: true, name: true, floor: true, sizeSqm: true, bedrooms: true, bathrooms: true, unitType: true, rentAmount: true, status: true, imageUrl: true,
        property: { select: { id: true, name: true } },
        leases: { where: { status: "ACTIVE" }, orderBy: { startDate: "asc" }, take: 1, select: { id: true, endDate: true, tenant: { select: { id: true, fullName: true, photoUrl: true } } } },
      },
    }),
    db.unit.groupBy({ by: ["status"], where: base, _count: true }),
  ]);
  const counts = Object.fromEntries(groups.map((g) => [g.status, g._count])) as Partial<Record<UnitStatusValue, number>>;
  return { units: units.map((u) => ({ ...u, lease: u.leases[0] ?? null })), counts };
}

/** Unit details: the unit, its current lease and tenant, money owing, lease history and repairs. */
export async function getUnit(ctx: ActorContext, id: string) {
  assertCan(ctx, "units.view");
  const unit = await db.unit.findFirst({
    where: { id, organizationId: ctx.organizationId },
    include: {
      property: { select: { id: true, name: true, address: true } },
      leases: {
        orderBy: { startDate: "desc" },
        take: 10,
        select: { id: true, code: true, status: true, startDate: true, endDate: true, rentAmount: true, gracePeriodDays: true, tenant: { select: { id: true, fullName: true, phone: true, photoUrl: true } } },
      },
      maintenance: { orderBy: { reportedAt: "desc" }, take: 5, select: { id: true, title: true, status: true, priority: true, reportedAt: true } },
    },
  });
  if (!unit || !canSeeProperty(ctx, unit.propertyId)) throw new NotFoundError("Unit not found.");
  const active = unit.leases.find((l) => l.status === "ACTIVE") ?? null;
  const today = kigaliToday();
  const open = active
    ? await db.rentSchedule.findMany({ where: { leaseId: active.id, ...OPEN_SCHEDULE }, orderBy: { dueDate: "asc" }, select: { dueDate: true, amountDue: true, amountPaid: true } })
    : [];
  const rows = open.map((s) => ({ ...s, graceDays: active!.gracePeriodDays }));
  return { unit, activeLease: active, owing: balanceDue(rows, today), nextDue: rows.find((r) => r.amountPaid < r.amountDue) ?? null };
}

export type UnitInput = {
  name: string;
  floor?: string | null;
  section?: string | null;
  unitType?: string | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  sizeSqm?: number | null;
  rentAmount: number;
  status: ManualUnitStatus;
  description?: string | null;
  imageUrl?: string | null;
};

/**
 * Add one unit, or `count` similar units named name+1..name+count (e.g. "A" × 4 → A1–A4).
 * Names must be unique within the property.
 */
export async function createUnits(ctx: ActorContext, propertyId: string, input: UnitInput, count = 1) {
  assertCan(ctx, "units.manage");
  if (!canSeeProperty(ctx, propertyId)) throw new NotFoundError("Property not found.");
  const property = await db.property.findFirst({ where: { id: propertyId, organizationId: ctx.organizationId, status: { not: "ARCHIVED" } }, select: { id: true } });
  if (!property) throw new NotFoundError("Property not found.");
  if (count < 1 || count > 100) throw new DomainError("Add between 1 and 100 units at a time.", "count");
  const names = count === 1 ? [input.name] : Array.from({ length: count }, (_, i) => `${input.name}${i + 1}`);
  const taken = await db.unit.findMany({ where: { propertyId, name: { in: names, mode: "insensitive" } }, select: { name: true } });
  if (taken.length) throw new DomainError(`This property already has unit${taken.length > 1 ? "s" : ""} ${taken.map((t) => t.name).join(", ")}.`, "name");

  return db.$transaction(async (tx) => {
    const created = [];
    for (const name of names) {
      const code = await nextCode(tx, ctx.organizationId, "unit", "UNT");
      created.push(await tx.unit.create({ data: { organizationId: ctx.organizationId, propertyId, code, ...input, name } }));
    }
    await audit(tx, ctx, { action: "unit.create", entityType: "Property", entityId: propertyId, after: created.map((u) => ({ id: u.id, name: u.name, rentAmount: u.rentAmount })) });
    return created;
  }, { timeout: 30_000, maxWait: 10_000 });
}

export async function updateUnit(ctx: ActorContext, id: string, input: UnitInput) {
  assertCan(ctx, "units.manage");
  const before = await db.unit.findFirst({ where: { id, organizationId: ctx.organizationId } });
  if (!before || !canSeeProperty(ctx, before.propertyId)) throw new NotFoundError("Unit not found.");
  const dup = await db.unit.findFirst({ where: { propertyId: before.propertyId, name: { equals: input.name, mode: "insensitive" }, id: { not: id } }, select: { id: true } });
  if (dup) throw new DomainError("Another unit in this property has that name.", "name");
  // An occupied unit stays occupied until its lease ends; status is not editable then.
  const status = before.status === "OCCUPIED" ? "OCCUPIED" : input.status;
  return db.$transaction(async (tx) => {
    const after = await tx.unit.update({ where: { id }, data: { ...input, status, imageUrl: input.imageUrl === undefined ? before.imageUrl : input.imageUrl } });
    await audit(tx, ctx, { action: "unit.update", entityType: "Unit", entityId: id, before, after });
    return { before, after };
  });
}

/** Units a new tenant can move into (vacant or reserved), for the Add Tenant picker. */
export async function listAssignableUnits(ctx: ActorContext) {
  return db.unit.findMany({
    where: { organizationId: ctx.organizationId, ...propertyScope(ctx), status: { in: ["AVAILABLE", "RESERVED"] }, property: { status: "ACTIVE" } },
    orderBy: [{ property: { name: "asc" } }, { name: "asc" }],
    select: { id: true, name: true, rentAmount: true, property: { select: { name: true } } },
  });
}

/**
 * Occupied Units overview (mockup 8):
 * - due soon: active leases whose oldest unpaid rent falls due within 7 days (or is already late)
 * - recently paid: latest completed payment per lease in the last 30 days
 */
export async function occupiedOverview(ctx: ActorContext) {
  assertCan(ctx, "units.view");
  const today = kigaliToday();
  const scope = propertyScope(ctx);
  const [occupied, open, paid] = await Promise.all([
    db.unit.count({ where: { organizationId: ctx.organizationId, ...scope, status: "OCCUPIED", property: { status: { not: "ARCHIVED" } } } }),
    db.rentSchedule.findMany({
      where: { organizationId: ctx.organizationId, ...OPEN_SCHEDULE, dueDate: { lte: addDays(today, 7) }, lease: { status: "ACTIVE", ...scope } },
      orderBy: { dueDate: "asc" },
      select: {
        id: true, dueDate: true, amountDue: true, amountPaid: true,
        lease: { select: { id: true, gracePeriodDays: true, unit: { select: { id: true, name: true } }, property: { select: { name: true } }, tenant: { select: { id: true, fullName: true, photoUrl: true, phone: true } } } },
      },
    }),
    db.payment.findMany({
      where: { organizationId: ctx.organizationId, status: "COMPLETED", paidAt: { gte: addDays(today, -30) }, lease: scope },
      orderBy: { paidAt: "desc" },
      take: 50,
      select: {
        id: true, amount: true, paidAt: true,
        lease: { select: { id: true, unit: { select: { id: true, name: true } }, property: { select: { name: true } }, tenant: { select: { id: true, fullName: true, photoUrl: true } } } },
      },
    }),
  ]);
  const seen = new Set<string>();
  const dueSoon = open
    .filter((s) => s.amountPaid < s.amountDue && !seen.has(s.lease.id) && seen.add(s.lease.id))
    .map((s) => ({ ...s, state: liveStatus({ ...s, graceDays: s.lease.gracePeriodDays }, today), balance: s.amountDue - s.amountPaid }));
  const paidSeen = new Set<string>();
  const recentlyPaid = paid.filter((p) => !paidSeen.has(p.lease.id) && paidSeen.add(p.lease.id));
  return { occupied, dueSoon, recentlyPaid };
}
