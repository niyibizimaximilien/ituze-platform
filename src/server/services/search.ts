import "server-only";
import { db } from "../db/client";
import { can, propertyScope, type ActorContext } from "../auth/context";
import { tenantScope } from "./tenants";

const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
const TAKE = 6;

/** One search box for the whole app; each group only if the role may see it, within its properties. */
export async function globalSearch(ctx: ActorContext, raw: string) {
  const q = raw.trim().slice(0, 80);
  if (q.length < 2) return null;
  const org = ctx.organizationId;
  const s = propertyScope(ctx);
  const digits = q.replace(/\D/g, "");
  const [properties, units, tenants, leases, payments, repairs, expenses] = await Promise.all([
    can(ctx, "properties.view") ? db.property.findMany({ where: { organizationId: org, ...(s.propertyId ? { id: s.propertyId } : {}), OR: [{ name: ci(q) }, { code: ci(q) }, { district: ci(q) }, { sector: ci(q) }] }, take: TAKE, orderBy: { name: "asc" }, select: { id: true, name: true, code: true, district: true, sector: true } }) : [],
    can(ctx, "units.view") ? db.unit.findMany({ where: { organizationId: org, ...s, OR: [{ name: ci(q) }, { code: ci(q) }] }, take: TAKE, orderBy: { name: "asc" }, select: { id: true, name: true, code: true, status: true, property: { select: { name: true } } } }) : [],
    can(ctx, "tenants.view") ? db.tenant.findMany({ where: { organizationId: org, ...tenantScope(ctx), OR: [{ fullName: ci(q) }, { code: ci(q) }, { email: ci(q) }, ...(digits.length >= 4 ? [{ phone: { contains: digits.slice(-9) } }] : [])] }, take: TAKE, orderBy: { fullName: "asc" }, select: { id: true, fullName: true, code: true, phone: true, photoUrl: true, status: true } }) : [],
    can(ctx, "leases.view") ? db.lease.findMany({ where: { organizationId: org, ...s, OR: [{ code: ci(q) }, { tenant: { fullName: ci(q) } }] }, take: TAKE, orderBy: { startDate: "desc" }, select: { id: true, code: true, status: true, tenant: { select: { fullName: true } }, unit: { select: { name: true } } } }) : [],
    can(ctx, "payments.view") ? db.payment.findMany({ where: { organizationId: org, ...(s.propertyId ? { lease: { propertyId: s.propertyId } } : {}), OR: [{ reference: ci(q) }, { transactionRef: ci(q) }, { receipt: { number: ci(q) } }] }, take: TAKE, orderBy: { paidAt: "desc" }, select: { id: true, reference: true, amount: true, status: true, paidAt: true, tenant: { select: { fullName: true } } } }) : [],
    can(ctx, "maintenance.view") ? db.maintenanceRequest.findMany({ where: { organizationId: org, ...s, OR: [{ code: ci(q) }, { title: ci(q) }] }, take: TAKE, orderBy: { reportedAt: "desc" }, select: { id: true, code: true, title: true, status: true, property: { select: { name: true } } } }) : [],
    can(ctx, "expenses.view") ? db.expense.findMany({ where: { organizationId: org, ...(s.propertyId ? { propertyId: s.propertyId } : {}), OR: [{ code: ci(q) }, { title: ci(q) }, { vendor: ci(q) }] }, take: TAKE, orderBy: { paidAt: "desc" }, select: { id: true, code: true, title: true, amount: true, status: true } }) : [],
  ]);
  const total = properties.length + units.length + tenants.length + leases.length + payments.length + repairs.length + expenses.length;
  return { q, total, properties, units, tenants, leases, payments, repairs, expenses };
}
