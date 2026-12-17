/**
 * Development / demo data. Creates ONE organization flagged isSample = true,
 * so it is always distinguishable from real customer records, and never
 * touches any other organization. Safe to re-run: the sample org is rebuilt.
 *
 *   npm run db:seed
 *
 * Sign in as  demo@ituze.rw / Demo2026!  (owner), or the staff accounts below.
 * Tenant portal: tenant@demo.ituze.rw / Demo2026!
 */
import "dotenv/config";
import { db } from "../src/server/db/client";
import { hashPassword } from "../src/server/auth/password";
import { bootstrapOrganization } from "../src/server/services/organization";
import { allocatePayment, buildSchedule, scheduleStatus, utcDate } from "../src/server/domain/rent";
import { kigaliToday } from "../src/lib/dates";

const PASSWORD = "Demo2026!";

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_SAMPLE_SEED !== "true") {
    throw new Error("Refusing to seed sample data in production. Set ALLOW_SAMPLE_SEED=true to override.");
  }

  // Rebuild the sample org from scratch (audit rows are append-only, so they are kept detached).
  const old = await db.organization.findMany({ where: { isSample: true }, select: { id: true } });
  for (const o of old) {
    await db.$executeRaw`ALTER TABLE "AuditLog" DISABLE TRIGGER audit_log_no_update`;
    // Assignments point at memberships and requests, which cascade along different paths.
    await db.maintenanceAssignment.deleteMany({ where: { request: { organizationId: o.id } } });
    await db.paymentAllocation.deleteMany({ where: { payment: { organizationId: o.id } } });
    await db.organization.delete({ where: { id: o.id } });
    await db.$executeRaw`ALTER TABLE "AuditLog" ENABLE TRIGGER audit_log_no_update`;
  }
  await db.user.deleteMany({ where: { email: { endsWith: "@demo.ituze.rw" } } });
  await db.user.deleteMany({ where: { email: "demo@ituze.rw" } });

  const passwordHash = await hashPassword(PASSWORD);
  const today = kigaliToday();

  const org = await db.organization.create({
    data: { name: "Ituze Demo Properties", businessType: "Real Estate & Rental Management", city: "Kigali", district: "Gasabo", isSample: true, email: "demo@ituze.rw", phone: "+250 788 123 456" },
  });
  const roles = await db.$transaction((tx) => bootstrapOrganization(tx, org.id));

  const people = [
    { email: "demo@ituze.rw", fullName: "Fiston Giraneza", role: roles.owner, title: "Admin" },
    { email: "claudine@demo.ituze.rw", fullName: "Claudine Uwase", role: roles.property_manager, title: "Property Manager" },
    { email: "eric@demo.ituze.rw", fullName: "Eric Niyonsaba", role: roles.finance, title: "Finance Officer" },
    { email: "patrick@demo.ituze.rw", fullName: "Patrick Kamanzi", role: roles.maintenance, title: "Technician" },
  ];
  const members: Record<string, { userId: string; membershipId: string }> = {};
  for (const p of people) {
    const user = await db.user.create({ data: { email: p.email, fullName: p.fullName, passwordHash, phone: "+250 788 000 000", emailVerifiedAt: new Date() } });
    const m = await db.membership.create({ data: { organizationId: org.id, userId: user.id, roleId: p.role, title: p.title } });
    members[p.email] = { userId: user.id, membershipId: m.id };
  }
  const ownerId = members["demo@ituze.rw"].userId;

  const types = Object.fromEntries((await db.propertyType.findMany({ where: { organizationId: org.id } })).map((t) => [t.name, t.id]));
  const cats = Object.fromEntries((await db.expenseCategory.findMany({ where: { organizationId: org.id } })).map((c) => [c.key, c.id]));

  const propertyDefs = [
    { name: "Green View Apartments", sector: "Kacyiru", district: "Gasabo", type: "Apartment", units: 12, rent: 500_000 },
    { name: "Palm Residency", sector: "Remera", district: "Gasabo", type: "Residential Building", units: 8, rent: 350_000 },
    { name: "City Heights", sector: "Nyarutarama", district: "Gasabo", type: "Apartment", units: 10, rent: 650_000 },
    { name: "Ubumwe Villas", sector: "Gacuriro", district: "Gasabo", type: "Individual House", units: 4, rent: 800_000 },
    { name: "Gisozi Plaza", sector: "Gisozi", district: "Gasabo", type: "Commercial Building", units: 6, rent: 450_000 },
  ];
  const firstNames = ["Aisha", "Brian", "Grace", "David", "Lilian", "Eric", "Uwase", "Habimana", "Mukamana", "Rugamba", "Niyonsenga", "Jean", "Mutesi", "Kamau", "Alice", "Emmanuel", "Linda", "Kevin", "Sandrine", "Olivier", "Diane", "Yves", "Clarisse", "Patrick", "Aline", "Didier", "Josiane", "Fabrice"];
  const lastNames = ["Mwangi", "Otieno", "Wanjiku", "Uwimana", "Njeri", "Kamau", "Claudine", "Eric", "Ange", "Patrick", "David", "Claude", "Ange", "Njoroge", "Mukeshimana", "Ndayisenga", "Umutoni", "Habineza"];

  const seq = { prp: 0, unt: 0, ten: 0, lse: 0, pay: 0, rcpt: 0, mr: 0, exp: 0 };
  const code = (k: keyof typeof seq, prefix: string, pad = 4) => `${prefix}-${String(++seq[k]).padStart(pad, "0")}`;

  let nameIdx = 0;
  for (const [pi, def] of propertyDefs.entries()) {
    const property = await db.property.create({
      data: {
        organizationId: org.id, code: code("prp", "PRP"), name: def.name, propertyTypeId: types[def.type],
        district: def.district, sector: def.sector, city: "Kigali", address: `KG ${100 + pi * 7} St, ${def.sector}`,
        plannedUnits: def.units, rentMin: def.rent, rentMax: Math.round(def.rent * 1.3), createdById: ownerId,
        registeredAt: utcDate(2025, pi, 10),
      },
    });
    for (let u = 0; u < def.units; u++) {
      const floor = Math.floor(u / 4) + 1;
      const name = `${String.fromCharCode(65 + Math.floor(u / 4))}${(u % 4) + 1}`;
      const rent = def.rent + (u % 3) * 50_000;
      const roll = (pi * 7 + u * 3) % 10;
      const status = roll < 7 ? "OCCUPIED" : roll === 7 ? "RESERVED" : roll === 8 ? "UNDER_MAINTENANCE" : "AVAILABLE";
      const unit = await db.unit.create({
        data: {
          organizationId: org.id, propertyId: property.id, code: code("unt", "UNT"), name, floor: `Floor ${floor}`,
          unitType: def.type === "Commercial Building" ? "Shop" : "Apartment", bedrooms: def.type === "Commercial Building" ? null : 1 + (u % 3),
          sizeSqm: 42 + (u % 3) * 16, rentAmount: rent, status: status === "OCCUPIED" ? "AVAILABLE" : status,
        },
      });
      if (status !== "OCCUPIED") continue;

      const fullName = `${firstNames[nameIdx % firstNames.length]} ${lastNames[(nameIdx * 5) % lastNames.length]}`;
      nameIdx++;
      const tenant = await db.tenant.create({
        data: {
          organizationId: org.id, code: code("ten", "TEN"), fullName, phone: `+250 78${String(1000000 + nameIdx * 7919).slice(0, 7)}`,
          email: `${fullName.toLowerCase().replace(/\s+/g, ".")}@example.rw`, nationalIdNumber: `1199${String(80000000000 + nameIdx * 104729).slice(0, 12)}`,
          emergencyContactName: "Family contact", emergencyContactPhone: "+250 788 555 000", status: "ACTIVE", createdById: ownerId,
        },
      });
      // Leases started 3–11 months ago; some end within the next 60 days.
      const monthsAgo = 3 + ((u + pi) % 9);
      const start = utcDate(today.getUTCFullYear(), today.getUTCMonth() - monthsAgo, 1);
      const months = (u + pi) % 5 === 0 ? monthsAgo + 1 : 12;
      const end = new Date(utcDate(start.getUTCFullYear(), start.getUTCMonth() + months, 1).getTime() - 86_400_000);
      const lease = await db.lease.create({
        data: {
          organizationId: org.id, code: code("lse", "LSE"), tenantId: tenant.id, unitId: unit.id, propertyId: property.id,
          startDate: start, endDate: end, moveInDate: start, rentAmount: rent, depositAmount: rent, depositStatus: "HELD",
          occupants: 1 + (u % 3), status: "ACTIVE", activatedAt: start, approvedById: ownerId, createdById: ownerId,
          terms: "12-month lease. Tenant is responsible for rent, utilities and general unit upkeep.",
        },
      });
      await db.unit.update({ where: { id: unit.id }, data: { status: "OCCUPIED" } });

      const periods = buildSchedule({ startDate: start, endDate: end, rentAmount: rent, frequency: "MONTHLY" });
      const schedules = [];
      for (const p of periods) {
        schedules.push(await db.rentSchedule.create({ data: { organizationId: org.id, leaseId: lease.id, ...p } }));
      }
      // Payment behaviour: most pay every due period; some are late or partial on the latest one.
      const behaviour = (nameIdx * 3) % 7; // 0: one month behind, 1: partial on latest, else: up to date
      const due = schedules.filter((s) => s.dueDate <= today);
      for (const [i, s] of due.entries()) {
        const isLatest = i === due.length - 1;
        if (isLatest && behaviour === 0) continue;
        const amount = isLatest && behaviour === 1 ? Math.round(s.amountDue / 2) : s.amountDue;
        const paidAt = new Date(s.dueDate.getTime() + ((nameIdx + i) % 6) * 86_400_000 + 9 * 3600_000);
        const fresh = await db.rentSchedule.findUniqueOrThrow({ where: { id: s.id } });
        const { allocations } = allocatePayment(amount, [{ id: fresh.id, dueDate: fresh.dueDate, amountDue: fresh.amountDue, amountPaid: fresh.amountPaid }]);
        const method = (["MTN_MOMO", "BANK_TRANSFER", "AIRTEL_MONEY", "CASH"] as const)[(nameIdx + i) % 4];
        const payment = await db.payment.create({
          data: {
            organizationId: org.id, reference: code("pay", "PAY", 6), tenantId: tenant.id, leaseId: lease.id, amount, method,
            transactionRef: method === "CASH" ? null : `TX${seq.pay}${nameIdx}${i}`, paidAt, status: "COMPLETED",
            recordedById: members["eric@demo.ituze.rw"].userId, verifiedById: members["eric@demo.ituze.rw"].userId, verifiedAt: paidAt,
            allocations: { create: allocations },
          },
        });
        await db.receipt.create({ data: { organizationId: org.id, paymentId: payment.id, number: code("rcpt", "RCPT", 6), issuedAt: paidAt } });
        const paid = fresh.amountPaid + amount;
        await db.rentSchedule.update({ where: { id: s.id }, data: { amountPaid: paid } });
      }
      // Bring every schedule's status in line with today.
      for (const s of await db.rentSchedule.findMany({ where: { leaseId: lease.id } })) {
        await db.rentSchedule.update({ where: { id: s.id }, data: { status: scheduleStatus(s, today, 5) } });
      }
    }
  }

  // Maintenance requests
  const units = await db.unit.findMany({ where: { organizationId: org.id }, include: { leases: { where: { status: "ACTIVE" } } }, take: 40 });
  const tech = members["patrick@demo.ituze.rw"].membershipId;
  const issues = [
    { title: "Water leak in bathroom", category: "plumbing", priority: "HIGH", status: "SUBMITTED" },
    { title: "Power outage", category: "electrical", priority: "URGENT", status: "SUBMITTED" },
    { title: "AC not cooling", category: "hvac", priority: "MEDIUM", status: "IN_PROGRESS" },
    { title: "Broken door lock", category: "locks", priority: "HIGH", status: "ASSIGNED" },
    { title: "Toilet not flushing", category: "plumbing", priority: "MEDIUM", status: "PENDING_REVIEW" },
    { title: "Light bulb replacement", category: "electrical", priority: "LOW", status: "COMPLETED" },
    { title: "Kitchen sink leak", category: "plumbing", priority: "MEDIUM", status: "COMPLETED" },
  ] as const;
  for (const [i, issue] of issues.entries()) {
    const unit = units[(i * 5) % units.length];
    const reportedAt = new Date(today.getTime() - (i + 1) * 2 * 86_400_000 + 10 * 3600_000);
    const req = await db.maintenanceRequest.create({
      data: {
        organizationId: org.id, code: `MR-${2841 + i}`, propertyId: unit.propertyId, unitId: unit.id, tenantId: unit.leases[0]?.tenantId,
        title: issue.title, description: `${issue.title}. Reported by the tenant.`, category: issue.category, priority: issue.priority,
        status: issue.status, reportedAt, reportedById: ownerId, estimatedCost: 50_000 + i * 15_000,
        actualCost: issue.status === "COMPLETED" ? 45_000 + i * 12_000 : null,
        completedAt: issue.status === "COMPLETED" ? new Date(reportedAt.getTime() + 86_400_000) : null,
      },
    });
    await db.maintenanceUpdate.create({ data: { requestId: req.id, toStatus: "SUBMITTED", actorId: ownerId, createdAt: reportedAt } });
    if (["ASSIGNED", "IN_PROGRESS", "COMPLETED"].includes(issue.status)) {
      await db.maintenanceAssignment.create({ data: { requestId: req.id, membershipId: tech, assignedById: ownerId } });
    }
    if (issue.status === "COMPLETED") {
      await db.expense.create({
        data: {
          organizationId: org.id, code: code("exp", "EXP"), title: issue.title, categoryId: cats.maintenance, propertyId: unit.propertyId, unitId: unit.id,
          maintenanceRequestId: req.id, amount: req.actualCost!, paidAt: today, method: "MTN_MOMO", vendor: "Kigali Plumbers Ltd",
          status: "APPROVED", recordedById: ownerId, approvedById: ownerId, approvedAt: new Date(),
        },
      });
    }
  }

  // Operating expenses, last 6 months
  const props = await db.property.findMany({ where: { organizationId: org.id } });
  const expenseDefs = [
    { title: "Electricity bill (common areas)", cat: "utilities", vendor: "REG / EUCL", amount: 420_000 },
    { title: "Security service (monthly)", cat: "security", vendor: "SafeGuard Security", amount: 300_000 },
    { title: "Cleaning supplies", cat: "cleaning", vendor: "CleanMart Ltd", amount: 82_000 },
    { title: "Property tax (RRA)", cat: "taxes", vendor: "RRA", amount: 370_000 },
  ];
  for (let m = 0; m < 6; m++) {
    for (const [i, e] of expenseDefs.entries()) {
      if (e.cat === "taxes" && m % 3 !== 0) continue;
      const paidAt = utcDate(today.getUTCFullYear(), today.getUTCMonth() - m, 5 + i * 3);
      if (paidAt > today) continue;
      await db.expense.create({
        data: {
          organizationId: org.id, code: code("exp", "EXP"), title: e.title, categoryId: cats[e.cat], propertyId: props[(m + i) % props.length].id,
          amount: e.amount + m * 5_000, paidAt, method: "BANK_TRANSFER", vendor: e.vendor,
          status: m === 0 && i === 3 ? "PENDING" : "APPROVED", recordedById: ownerId,
          approvedById: m === 0 && i === 3 ? null : ownerId, approvedAt: m === 0 && i === 3 ? null : paidAt,
        },
      });
    }
  }

  // Sequences continue after the seeded codes
  for (const [key, value] of Object.entries({ property: seq.prp, unit: seq.unt, tenant: seq.ten, lease: seq.lse, payment: seq.pay, receipt: seq.rcpt, expense: seq.exp, maintenance: 2841 + issues.length })) {
    await db.sequence.create({ data: { organizationId: org.id, key, value } });
  }

  // A tenant portal login for one tenant with an active lease.
  // Prefer someone who still owes this period, so the portal shows a real "rent due" state.
  const owing = await db.rentSchedule.findFirst({ where: { organizationId: org.id, status: { in: ["DUE", "PARTIAL", "OVERDUE"] }, lease: { status: "ACTIVE" } }, orderBy: { dueDate: "desc" }, select: { lease: { select: { tenantId: true } } } });
  const portalTenant = await db.tenant.findFirst({ where: owing ? { id: owing.lease.tenantId } : { organizationId: org.id, leases: { some: { status: "ACTIVE" } } }, orderBy: { code: "asc" } });
  if (portalTenant) {
    const tUser = await db.user.create({ data: { email: "tenant@demo.ituze.rw", fullName: portalTenant.fullName, phone: portalTenant.phone, passwordHash, emailVerifiedAt: new Date() } });
    await db.tenant.update({ where: { id: portalTenant.id }, data: { userId: tUser.id, email: "tenant@demo.ituze.rw" } });
    await db.membership.create({ data: { organizationId: org.id, userId: tUser.id, roleId: roles.tenant, title: "Tenant", allProperties: false } });
    console.log(`Tenant portal: tenant@demo.ituze.rw / ${PASSWORD} (${portalTenant.fullName})`);
  }

  await db.notification.createMany({
    data: [
      { organizationId: org.id, userId: ownerId, type: "maintenance_new", title: "New maintenance request", body: "Water leak in bathroom was reported.", link: "/maintenance" },
      { organizationId: org.id, userId: ownerId, type: "lease_expiring", title: "Leases ending soon", body: "Some leases end within 60 days.", link: "/leases?status=expiring" },
      { organizationId: org.id, userId: ownerId, type: "expense_approval", title: "Expense awaiting approval", body: "Property tax (RRA) needs your approval.", link: "/expenses" },
    ],
  });

  const counts = {
    properties: await db.property.count({ where: { organizationId: org.id } }),
    units: await db.unit.count({ where: { organizationId: org.id } }),
    tenants: await db.tenant.count({ where: { organizationId: org.id } }),
    payments: await db.payment.count({ where: { organizationId: org.id } }),
  };
  console.log("Sample organization ready:", counts);
  console.log(`Sign in: demo@ituze.rw / ${PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
