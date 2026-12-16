import type { Prisma } from "@/generated/prisma/client";
import { PERMISSIONS, SYSTEM_ROLES, type SystemRoleKey } from "../auth/permissions";

export const DEFAULT_PROPERTY_TYPES: { name: string; category: string }[] = [
  { name: "Residential Building", category: "residential" },
  { name: "Apartment", category: "residential" },
  { name: "Individual House", category: "residential" },
  { name: "Commercial Building", category: "commercial" },
  { name: "Office Space", category: "commercial" },
  { name: "Mixed Use", category: "mixed" },
  { name: "Other", category: "other" },
];

export const DEFAULT_EXPENSE_CATEGORIES: { key: string; name: string }[] = [
  { key: "maintenance", name: "Repairs & Maintenance" },
  { key: "cleaning", name: "Cleaning" },
  { key: "security", name: "Security" },
  { key: "utilities", name: "Utilities (Water & Electricity)" },
  { key: "management", name: "Property Management" },
  { key: "administrative", name: "Administrative" },
  { key: "insurance", name: "Insurance" },
  { key: "taxes", name: "Taxes & Levies" },
  { key: "other", name: "Other" },
];

export const DEFAULT_ORG_SETTINGS = {
  defaultDueDay: 1,
  gracePeriodDays: 5,
  leaseExpiringWindowDays: 30,
  expenseApprovalThreshold: 0, // expenses above this need approval; 0 = all need approval
};

/** Make sure every permission key in code exists in the Permission table. Idempotent. */
export async function syncPermissions(tx: Prisma.TransactionClient) {
  for (const [key, meta] of Object.entries(PERMISSIONS)) {
    await tx.permission.upsert({
      where: { key },
      create: { key, module: meta.module, description: meta.description },
      update: { module: meta.module, description: meta.description },
    });
  }
}

/** Seed a new organization's system roles and configurable lists. Returns role ids by key. */
export async function bootstrapOrganization(tx: Prisma.TransactionClient, organizationId: string) {
  await syncPermissions(tx);

  const roleIds = {} as Record<SystemRoleKey, string>;
  for (const [key, def] of Object.entries(SYSTEM_ROLES) as [SystemRoleKey, (typeof SYSTEM_ROLES)[SystemRoleKey]][]) {
    const role = await tx.role.create({
      data: {
        organizationId,
        key,
        name: def.name,
        description: def.description,
        isSystem: true,
        permissions: { create: def.permissions.map((permissionKey) => ({ permissionKey })) },
      },
    });
    roleIds[key] = role.id;
  }

  await tx.propertyType.createMany({
    data: DEFAULT_PROPERTY_TYPES.map((t) => ({ organizationId, ...t })),
  });
  await tx.expenseCategory.createMany({
    data: DEFAULT_EXPENSE_CATEGORIES.map((c) => ({ organizationId, ...c })),
  });
  await tx.reminderRule.createMany({
    data: [
      { organizationId, kind: "RENT_UPCOMING", offsetDays: 3 },
      { organizationId, kind: "RENT_OVERDUE", offsetDays: 1 },
      { organizationId, kind: "RENT_OVERDUE", offsetDays: 7 },
      { organizationId, kind: "LEASE_EXPIRING", offsetDays: 60 },
      { organizationId, kind: "LEASE_EXPIRING", offsetDays: 30 },
    ],
  });
  await tx.organization.update({ where: { id: organizationId }, data: { settings: DEFAULT_ORG_SETTINGS } });

  return roleIds;
}
