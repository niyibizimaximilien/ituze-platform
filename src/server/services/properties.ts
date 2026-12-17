import "server-only";
import { db } from "../db/client";
import { audit } from "../audit";
import { nextCode } from "../sequence";
import { assertCan, canSeeProperty, DomainError, NotFoundError, type ActorContext } from "../auth/context";
import { kigaliToday } from "@/lib/dates";
import { balanceDue, OPEN_SCHEDULE } from "./rent-ledger";

export type PropertyFilter = "all" | "occupied" | "vacant";

function propertyIdScope(ctx: ActorContext) {
  return ctx.propertyIds ? { id: { in: [...ctx.propertyIds] } } : {};
}

function assertProperty(ctx: ActorContext, id: string) {
  if (!canSeeProperty(ctx, id)) throw new NotFoundError("Property not found.");
}

/**
 * Properties with live unit counts and rent roll (sum of monthly rent on
 * active leases). Filter "occupied" = at least one occupied unit; "vacant" =
 * at least one vacant unit.
 */
export async function listProperties(ctx: ActorContext, opts: { filter?: PropertyFilter; q?: string; includeArchived?: boolean } = {}) {
  assertCan(ctx, "properties.view");
  const where = {
    organizationId: ctx.organizationId,
    ...propertyIdScope(ctx),
    ...(opts.includeArchived ? {} : { status: { not: "ARCHIVED" as const } }),
    ...(opts.q ? { OR: [{ name: { contains: opts.q, mode: "insensitive" as const } }, { address: { contains: opts.q, mode: "insensitive" as const } }, { code: { contains: opts.q, mode: "insensitive" as const } }] } : {}),
  };
  const [properties, unitGroups, rentRoll] = await Promise.all([
    db.property.findMany({
      where,
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, address: true, district: true, sector: true, city: true, coverImageUrl: true, status: true, plannedUnits: true, rentMin: true, rentMax: true, propertyType: { select: { name: true } } },
    }),
    db.unit.groupBy({ by: ["propertyId", "status"], where: { organizationId: ctx.organizationId, status: { not: "INACTIVE" } }, _count: true }),
    db.lease.groupBy({ by: ["propertyId"], where: { organizationId: ctx.organizationId, status: "ACTIVE" }, _sum: { rentAmount: true } }),
  ]);
  const counts = new Map<string, { total: number; occupied: number; vacant: number }>();
  for (const g of unitGroups) {
    const c = counts.get(g.propertyId) ?? { total: 0, occupied: 0, vacant: 0 };
    c.total += g._count;
    if (g.status === "OCCUPIED") c.occupied += g._count;
    if (g.status === "AVAILABLE") c.vacant += g._count;
    counts.set(g.propertyId, c);
  }
  const roll = new Map(rentRoll.map((r) => [r.propertyId, r._sum.rentAmount ?? 0]));
  const rows = properties.map((p) => ({ ...p, units: counts.get(p.id) ?? { total: 0, occupied: 0, vacant: 0 }, monthlyRent: roll.get(p.id) ?? 0 }));
  const filtered = opts.filter === "occupied" ? rows.filter((r) => r.units.occupied > 0) : opts.filter === "vacant" ? rows.filter((r) => r.units.vacant > 0) : rows;
  return { rows: filtered, total: rows.length, occupiedCount: rows.filter((r) => r.units.occupied > 0).length, vacantCount: rows.filter((r) => r.units.vacant > 0).length };
}

/** Everything on Property Details: the property, live stats and its units with payment state. */
export async function getProperty(ctx: ActorContext, id: string) {
  assertCan(ctx, "properties.view");
  assertProperty(ctx, id);
  const today = kigaliToday();
  const [property, units, schedules, openMaintenance] = await Promise.all([
    db.property.findFirst({
      where: { id, organizationId: ctx.organizationId },
      include: { propertyType: { select: { id: true, name: true } } },
    }),
    db.unit.findMany({
      where: { propertyId: id, organizationId: ctx.organizationId },
      orderBy: [{ name: "asc" }],
      select: {
        id: true, code: true, name: true, floor: true, sizeSqm: true, bedrooms: true, rentAmount: true, status: true, unitType: true,
        leases: { where: { status: "ACTIVE" }, orderBy: { startDate: "asc" }, take: 1, select: { id: true, rentAmount: true, endDate: true, tenant: { select: { id: true, fullName: true, photoUrl: true } } } },
      },
    }),
    db.rentSchedule.findMany({
      where: { organizationId: ctx.organizationId, ...OPEN_SCHEDULE, dueDate: { lte: today }, lease: { propertyId: id } },
      select: { dueDate: true, amountDue: true, amountPaid: true, lease: { select: { unitId: true, gracePeriodDays: true } } },
    }),
    db.maintenanceRequest.count({ where: { organizationId: ctx.organizationId, propertyId: id, status: { notIn: ["COMPLETED", "REJECTED"] } } }),
  ]);
  if (!property) throw new NotFoundError("Property not found.");

  const owing = new Map<string, number>();
  for (const s of schedules) owing.set(s.lease.unitId, (owing.get(s.lease.unitId) ?? 0) + Math.max(0, s.amountDue - s.amountPaid));
  const active = units.filter((u) => u.status !== "INACTIVE");
  const occupied = active.filter((u) => u.status === "OCCUPIED").length;
  return {
    property,
    units: units.map((u) => ({ ...u, lease: u.leases[0] ?? null, amountOwing: owing.get(u.id) ?? 0 })),
    stats: {
      units: active.length,
      occupied,
      occupancyRate: active.length ? Math.round((occupied / active.length) * 100) : 0,
      monthlyIncome: units.reduce((s, u) => s + (u.leases[0]?.rentAmount ?? 0), 0),
      duePayments: balanceDue(schedules.map((s) => ({ ...s, graceDays: s.lease.gracePeriodDays })), today),
      openMaintenance,
    },
  };
}

export async function listPropertyTypes(ctx: ActorContext) {
  return db.propertyType.findMany({ where: { organizationId: ctx.organizationId, isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
}

export type PropertyInput = {
  name: string;
  address: string;
  district?: string | null;
  sector?: string | null;
  description?: string | null;
  propertyTypeId?: string | null;
  plannedUnits?: number | null;
  rentMin?: number | null;
  rentMax?: number | null;
  coverImageUrl?: string | null;
};

async function checkInput(ctx: ActorContext, input: PropertyInput, excludeId?: string) {
  if (input.rentMin != null && input.rentMax != null && input.rentMin > input.rentMax) throw new DomainError("The minimum rent can't be above the maximum.", "rentMax");
  if (input.propertyTypeId) {
    const t = await db.propertyType.findFirst({ where: { id: input.propertyTypeId, organizationId: ctx.organizationId }, select: { id: true } });
    if (!t) throw new DomainError("Choose a property type from the list.", "propertyTypeId");
  }
  const dup = await db.property.findFirst({
    where: { organizationId: ctx.organizationId, name: { equals: input.name, mode: "insensitive" }, status: { not: "ARCHIVED" }, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
  if (dup) throw new DomainError("You already have a property with this name.", "name");
}

export async function createProperty(ctx: ActorContext, input: PropertyInput) {
  assertCan(ctx, "properties.manage");
  await checkInput(ctx, input);
  return db.$transaction(async (tx) => {
    const code = await nextCode(tx, ctx.organizationId, "property", "PRP");
    const p = await tx.property.create({ data: { organizationId: ctx.organizationId, code, createdById: ctx.userId, ...input } });
    // Staff limited to certain properties keep access to what they create.
    if (ctx.propertyIds) await tx.propertyAccess.create({ data: { membershipId: ctx.membershipId, propertyId: p.id } });
    await audit(tx, ctx, { action: "property.create", entityType: "Property", entityId: p.id, after: p });
    return p;
  });
}

export async function updateProperty(ctx: ActorContext, id: string, input: PropertyInput) {
  assertCan(ctx, "properties.manage");
  assertProperty(ctx, id);
  const before = await db.property.findFirst({ where: { id, organizationId: ctx.organizationId } });
  if (!before) throw new NotFoundError("Property not found.");
  await checkInput(ctx, input, id);
  return db.$transaction(async (tx) => {
    const after = await tx.property.update({ where: { id }, data: { ...input, coverImageUrl: input.coverImageUrl === undefined ? before.coverImageUrl : input.coverImageUrl } });
    await audit(tx, ctx, { action: "property.update", entityType: "Property", entityId: id, before, after });
    return { before, after };
  });
}

/** Archive keeps the history; refused while a lease on the property is active. */
export async function archiveProperty(ctx: ActorContext, id: string) {
  assertCan(ctx, "properties.archive");
  assertProperty(ctx, id);
  const p = await db.property.findFirst({ where: { id, organizationId: ctx.organizationId }, select: { id: true, status: true } });
  if (!p) throw new NotFoundError("Property not found.");
  const live = await db.lease.count({ where: { propertyId: id, status: { in: ["ACTIVE", "PENDING_APPROVAL"] } } });
  if (live > 0) throw new DomainError(`This property still has ${live} active lease${live > 1 ? "s" : ""}. End them before archiving.`);
  return db.$transaction(async (tx) => {
    const after = await tx.property.update({ where: { id }, data: { status: "ARCHIVED", archivedAt: new Date() } });
    await audit(tx, ctx, { action: "property.archive", entityType: "Property", entityId: id, before: p, after: { status: after.status } });
    return after;
  });
}
