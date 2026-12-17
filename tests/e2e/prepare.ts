/**
 * Builds the end-to-end database: the sample organization (prisma/seed.ts) plus
 * a second, unrelated organization ("Rival Estates") whose records the sample
 * accounts must never reach. Writes the ids both organizations use to
 * tests/e2e/.fixtures.json for the specs.
 *
 * Run by tests/e2e/global-setup.ts, never by hand against a real database.
 */
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { db } from "../../src/server/db/client";
import { buildActorContext, registerOwner, resetPassword } from "../../src/server/services/auth";
import { grantPlatformAdmin } from "../../src/server/services/platform-admins";
import { createProperty } from "../../src/server/services/properties";
import { createUnits } from "../../src/server/services/units";
import { createTenant } from "../../src/server/services/tenants";
import { createLease } from "../../src/server/services/leases";
import { recordPayment } from "../../src/server/services/payments";
import { createRequest } from "../../src/server/services/maintenance";
import { createExpense, listCategories } from "../../src/server/services/expenses";
import { startConversation } from "../../src/server/services/messages";
import { kigaliToday } from "../../src/lib/dates";

export const RIVAL = { email: "rival@e2e.ituze.rw", password: "Rival2026!" };
export const PLATFORM_ADMIN = { email: "admin@e2e.ituze.rw", password: "Console2026!" };

/** A platform super admin, made the way a real one is: granted, then chooses a password through the one-time link. */
async function platformAdmin() {
  const { setupToken } = await grantPlatformAdmin(PLATFORM_ADMIN.email, "Platform Admin");
  await resetPassword(setupToken!, PLATFORM_ADMIN.password);
}

async function rivalOrganization() {
  const { user, organization } = await registerOwner({ fullName: "Rival Owner", email: RIVAL.email, password: RIVAL.password, organizationName: "Rival Estates" });
  const ctx = (await buildActorContext(user.id, organization.id))!;
  const property = await createProperty(ctx, { name: "Rival Towers", address: "Nyarutarama, Kigali" });
  const [unit] = await createUnits(ctx, property.id, { name: "R", rentAmount: 750_000, status: "AVAILABLE" }, 1);
  const tenant = await createTenant(ctx, { fullName: "Secret Rival Tenant", phone: "+250788999001" });
  const lease = (await createLease(ctx, { tenantId: tenant.id, unitId: unit.id, startDate: kigaliToday(), rentAmount: 750_000 }))!;
  const payment = await recordPayment(ctx, { leaseId: lease.id, amount: 750_000, method: "CASH", paidAt: new Date() });
  const repair = await createRequest(ctx, { propertyId: property.id, unitId: unit.id, title: "Rival boiler", category: "plumbing", priority: "HIGH" });
  const category = (await listCategories(ctx))[0];
  const expense = await createExpense(ctx, { title: "Rival security", categoryId: category.id, amount: 90_000, paidAt: kigaliToday(), propertyId: property.id });
  const conversation = await startConversation(ctx, { tenantId: tenant.id, body: "Rival private message" });
  const receipt = await db.receipt.findFirstOrThrow({ where: { paymentId: payment.id } });
  const role = await db.role.findFirstOrThrow({ where: { organizationId: organization.id } });
  const membership = await db.membership.findFirstOrThrow({ where: { organizationId: organization.id, userId: user.id } });
  return {
    organizationId: organization.id,
    property: property.id,
    unit: unit.id,
    tenant: tenant.id,
    lease: lease.id,
    payment: payment.id,
    receipt: receipt.paymentId,
    repair: repair.id,
    expense: expense.id,
    conversation: conversation.id,
    role: role.id,
    member: membership.id,
  };
}

/** One of each record in the sample organization, for detail-page checks. */
async function sampleOrganization() {
  const org = await db.organization.findFirstOrThrow({ where: { isSample: true } });
  const where = { organizationId: org.id };
  const portalUser = await db.user.findUniqueOrThrow({ where: { email: "tenant@demo.ituze.rw" } });
  const portalTenant = await db.tenant.findFirstOrThrow({ where: { ...where, userId: portalUser.id } });
  const ownPayment = await db.payment.findFirstOrThrow({ where: { ...where, tenantId: portalTenant.id, status: "COMPLETED" }, orderBy: { paidAt: "desc" } });
  const otherPayment = await db.payment.findFirstOrThrow({ where: { ...where, tenantId: { not: portalTenant.id }, status: "COMPLETED" }, orderBy: { paidAt: "desc" } });
  const otherRepair = await db.maintenanceRequest.findFirst({ where: { ...where, OR: [{ tenantId: { not: portalTenant.id } }, { tenantId: null }] } });
  const lease = await db.lease.findFirstOrThrow({ where: { ...where, status: "ACTIVE" } });
  const conversation = await db.conversation.findFirst({ where });
  const role = await db.role.findFirstOrThrow({ where: { ...where, key: "finance" } });
  const manager = await db.membership.findFirstOrThrow({ where: { ...where, user: { email: "claudine@demo.ituze.rw" } } });
  const expense = await db.expense.findFirstOrThrow({ where });
  const repair = await db.maintenanceRequest.findFirstOrThrow({ where });
  return {
    organizationId: org.id,
    property: lease.propertyId,
    unit: lease.unitId,
    tenant: lease.tenantId,
    lease: lease.id,
    payment: otherPayment.id,
    repair: repair.id,
    expense: expense.id,
    conversation: conversation?.id ?? null,
    role: role.id,
    member: manager.id,
    portal: { tenant: portalTenant.id, ownPayment: ownPayment.id, otherPayment: otherPayment.id, otherRepair: otherRepair?.id ?? null },
  };
}

async function main() {
  const rival = await rivalOrganization();
  const sample = await sampleOrganization();
  await platformAdmin();
  writeFileSync(new URL("./.fixtures.json", import.meta.url), JSON.stringify({ sample, rival }, null, 2));
  console.log("e2e fixtures ready");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
