import { beforeEach, describe, expect, it } from "vitest";
import { db, resetDb } from "../helpers";
import { DomainError, ForbiddenError, type ActorContext } from "@/server/auth/context";
import { buildActorContext, registerOwner } from "@/server/services/auth";
import { archiveProperty, createProperty, getProperty, listProperties } from "@/server/services/properties";
import { createUnits, listUnits, updateUnit, occupiedOverview } from "@/server/services/units";
import { createTenant, getTenant, listTenants, updateTenant } from "@/server/services/tenants";
import { getInsights } from "@/server/services/insights";
import { addDays, kigaliToday } from "@/lib/dates";

beforeEach(resetDb);

async function owner(): Promise<ActorContext> {
  const { user, organization } = await registerOwner({ fullName: "Owner", email: "o@ituze.rw", password: "Kigali2026", organizationName: "Org" });
  return (await buildActorContext(user.id, organization.id))!;
}

const person = { fullName: "Aisha Mwangi", phone: "+250788000001" };

describe("properties and units", () => {
  it("creates a property with a code and audit row, and counts its units live", async () => {
    const ctx = await owner();
    const p = await createProperty(ctx, { name: "Green View", address: "Kacyiru, Kigali", plannedUnits: 4, rentMin: 300_000, rentMax: 500_000 });
    expect(p.code).toBe("PRP-0001");
    expect(await db.auditLog.count({ where: { action: "property.create", entityId: p.id } })).toBe(1);
    await createUnits(ctx, p.id, { name: "A", rentAmount: 400_000, status: "AVAILABLE" }, 3);
    const units = await listUnits(ctx, { propertyId: p.id });
    expect(units.units.map((u) => u.name)).toEqual(["A1", "A2", "A3"]);
    const list = await listProperties(ctx);
    expect(list.rows[0].units).toEqual({ total: 3, occupied: 0, vacant: 3 });
    expect(list.rows[0].monthlyRent).toBe(0);
  });

  it("refuses duplicate property and unit names and a reversed rent range", async () => {
    const ctx = await owner();
    const p = await createProperty(ctx, { name: "Green View", address: "Kigali" });
    await expect(createProperty(ctx, { name: "green view", address: "x" })).rejects.toThrow(DomainError);
    await expect(createProperty(ctx, { name: "Other", address: "x", rentMin: 9, rentMax: 1 })).rejects.toThrow(/minimum rent/);
    await createUnits(ctx, p.id, { name: "A1", rentAmount: 1, status: "AVAILABLE" });
    await expect(createUnits(ctx, p.id, { name: "a1", rentAmount: 1, status: "AVAILABLE" })).rejects.toThrow(/already has unit/);
  });

  it("blocks roles without the permission", async () => {
    const ctx = await owner();
    const finance = { ...ctx, permissions: new Set(["properties.view", "dashboard.view"] as const) } as ActorContext;
    await expect(createProperty(finance, { name: "X", address: "Y" })).rejects.toThrow(ForbiddenError);
  });

  it("hides properties outside a manager's assigned scope", async () => {
    const ctx = await owner();
    const a = await createProperty(ctx, { name: "A", address: "x" });
    const b = await createProperty(ctx, { name: "B", address: "x" });
    const scoped = { ...ctx, propertyIds: [a.id] };
    expect((await listProperties(scoped)).rows.map((r) => r.name)).toEqual(["A"]);
    await expect(getProperty(scoped, b.id)).rejects.toThrow(/not found/);
  });
});

describe("tenants", () => {
  async function setup() {
    const ctx = await owner();
    const p = await createProperty(ctx, { name: "Green View", address: "Kigali" });
    const [unit] = await createUnits(ctx, p.id, { name: "A1", rentAmount: 500_000, status: "AVAILABLE" });
    return { ctx, p, unit };
  }

  it("adding a tenant with a unit starts the lease, its schedule and occupies the unit", async () => {
    const { ctx, p, unit } = await setup();
    const moveIn = addDays(kigaliToday(), -40);
    const t = await createTenant(ctx, person, { unitId: unit.id, moveInDate: moveIn, rentAmount: 500_000 });
    expect(t.status).toBe("ACTIVE");
    const lease = await db.lease.findFirstOrThrow({ where: { tenantId: t.id }, include: { schedules: true } });
    expect(lease.status).toBe("ACTIVE");
    expect(lease.schedules).toHaveLength(12);
    expect((await db.unit.findUniqueOrThrow({ where: { id: unit.id } })).status).toBe("OCCUPIED");

    // Two months have fallen due and nothing is paid: both show as owing.
    const profile = await getTenant(ctx, t.id);
    expect(profile.outstanding).toBe(1_000_000);
    const details = await getProperty(ctx, p.id);
    expect(details.stats).toMatchObject({ occupied: 1, monthlyIncome: 500_000, duePayments: 1_000_000 });
    const list = await listTenants(ctx);
    expect(list.tenants[0].rent.kind).toBe("overdue");

    const insights = await getInsights(ctx);
    expect(insights.todo.overdue[0].amount).toBeGreaterThan(0);
    expect(insights.ageing.d0_30 + insights.ageing.d31_60 + insights.ageing.d60).toBe(1_000_000);
    expect(insights.vacancy.units).toBe(0);
    const occ = await occupiedOverview(ctx);
    expect(occ.occupied).toBe(1);
    expect(occ.dueSoon).toHaveLength(1);
  });

  it("refuses a second tenant on an occupied unit and duplicate phone numbers", async () => {
    const { ctx, unit } = await setup();
    await createTenant(ctx, person, { unitId: unit.id, moveInDate: kigaliToday(), rentAmount: 500_000 });
    await expect(createTenant(ctx, { fullName: "Brian", phone: "+250788000002" }, { unitId: unit.id, moveInDate: kigaliToday(), rentAmount: 1 })).rejects.toThrow(/isn't free/);
    await expect(createTenant(ctx, { fullName: "Other", phone: person.phone })).rejects.toThrow(/already registered/);
    expect(await db.tenant.count()).toBe(1);
  });

  it("keeps an occupied unit occupied when edited, and masks IDs for roles without access", async () => {
    const { ctx, unit } = await setup();
    const t = await createTenant(ctx, { ...person, nationalIdNumber: "1199880012345678" }, { unitId: unit.id, moveInDate: kigaliToday(), rentAmount: 500_000 });
    const { after } = await updateUnit(ctx, unit.id, { name: "A1", rentAmount: 550_000, status: "AVAILABLE" });
    expect(after.status).toBe("OCCUPIED");
    const limited = { ...ctx, permissions: new Set([...ctx.permissions].filter((p) => p !== "tenants.view_sensitive")) } as ActorContext;
    expect((await getTenant(limited, t.id)).tenant.nationalIdNumber).toMatch(/^•+5678$/);
    await updateTenant(limited, t.id, { ...person, nationalIdNumber: "0000" });
    expect((await db.tenant.findUniqueOrThrow({ where: { id: t.id } })).nationalIdNumber).toBe("1199880012345678");
  });

  it("won't archive a property with an active lease", async () => {
    const { ctx, p, unit } = await setup();
    await createTenant(ctx, person, { unitId: unit.id, moveInDate: kigaliToday(), rentAmount: 500_000 });
    await expect(archiveProperty(ctx, p.id)).rejects.toThrow(/active lease/);
  });
});
