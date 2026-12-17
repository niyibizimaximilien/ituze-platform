/**
 * Database validation: read-only queries that look for records breaking the
 * business rules the app relies on. Each query returns the offending rows
 * (at most 20); an empty result means the rule holds. Used by
 * `npm run db:check`, by the integration tests and after the end-to-end run.
 *
 * "error" = money or access could be wrong; fix before going on.
 * "warning" = worth a look (e.g. a lease that ended but the unit still shows occupied).
 */
export type IntegrityCheck = { key: string; severity: "error" | "warning"; description: string; sql: string };

export const INTEGRITY_CHECKS: IntegrityCheck[] = [
  {
    key: "lease_cross_org",
    severity: "error",
    description: "Lease points at a tenant, unit or property of another organization, or at a unit outside its property",
    sql: `SELECT l.id, l.code FROM "Lease" l JOIN "Tenant" t ON t.id = l."tenantId" JOIN "Unit" u ON u.id = l."unitId" JOIN "Property" p ON p.id = l."propertyId"
          WHERE t."organizationId" <> l."organizationId" OR u."organizationId" <> l."organizationId" OR p."organizationId" <> l."organizationId" OR u."propertyId" <> l."propertyId"`,
  },
  {
    key: "unit_cross_org",
    severity: "error",
    description: "Unit belongs to a property of another organization",
    sql: `SELECT u.id, u.code FROM "Unit" u JOIN "Property" p ON p.id = u."propertyId" WHERE p."organizationId" <> u."organizationId"`,
  },
  {
    key: "payment_cross_org",
    severity: "error",
    description: "Payment belongs to a lease or tenant of another organization, or to a different tenant than its lease",
    sql: `SELECT pa.id, pa.reference FROM "Payment" pa JOIN "Lease" l ON l.id = pa."leaseId"
          WHERE l."organizationId" <> pa."organizationId" OR l."tenantId" <> pa."tenantId"`,
  },
  {
    key: "allocation_over_payment",
    severity: "error",
    description: "A payment is allocated to rent periods for more than its amount",
    sql: `SELECT pa.id, pa.reference, pa.amount, SUM(a.amount) AS allocated FROM "Payment" pa JOIN "PaymentAllocation" a ON a."paymentId" = pa.id
          GROUP BY pa.id HAVING SUM(a.amount) > pa.amount`,
  },
  {
    key: "allocation_wrong_lease",
    severity: "error",
    description: "A payment is allocated to a rent period of a different lease",
    sql: `SELECT a.id FROM "PaymentAllocation" a JOIN "Payment" pa ON pa.id = a."paymentId" JOIN "RentSchedule" s ON s.id = a."scheduleId" WHERE s."leaseId" <> pa."leaseId"`,
  },
  {
    key: "schedule_paid_mismatch",
    severity: "error",
    description: "A rent period's paid amount differs from the completed payments allocated to it",
    sql: `SELECT s.id, s."amountPaid", COALESCE(SUM(a.amount) FILTER (WHERE pa.status = 'COMPLETED'), 0) AS allocated
          FROM "RentSchedule" s LEFT JOIN "PaymentAllocation" a ON a."scheduleId" = s.id LEFT JOIN "Payment" pa ON pa.id = a."paymentId"
          GROUP BY s.id HAVING s."amountPaid" <> COALESCE(SUM(a.amount) FILTER (WHERE pa.status = 'COMPLETED'), 0)`,
  },
  {
    key: "schedule_status_mismatch",
    severity: "error",
    description: "A rent period is marked PAID but isn't fully paid, or is fully paid but not marked PAID",
    sql: `SELECT id, status, "amountDue", "amountPaid" FROM "RentSchedule"
          WHERE (status = 'PAID' AND "amountPaid" < "amountDue") OR (status IN ('DUE','OVERDUE','PARTIAL','UPCOMING') AND "amountDue" > 0 AND "amountPaid" >= "amountDue")`,
  },
  {
    key: "uncounted_allocations",
    severity: "error",
    // Reversed and refunded payments keep their allocations as history (the
    // rent they covered was restored), so only pending/failed/cancelled count.
    description: "A payment that was never completed has money allocated to rent",
    sql: `SELECT pa.id, pa.reference, pa.status FROM "Payment" pa WHERE pa.status IN ('PENDING','FAILED','CANCELLED') AND EXISTS (SELECT 1 FROM "PaymentAllocation" a WHERE a."paymentId" = pa.id)`,
  },
  {
    key: "completed_without_receipt",
    severity: "error",
    description: "A completed payment has no valid receipt",
    sql: `SELECT pa.id, pa.reference FROM "Payment" pa LEFT JOIN "Receipt" r ON r."paymentId" = pa.id AND r."voidedAt" IS NULL WHERE pa.status = 'COMPLETED' AND r.id IS NULL`,
  },
  {
    key: "receipt_without_completed_payment",
    severity: "error",
    description: "A valid receipt exists for a payment that isn't completed",
    sql: `SELECT r.id, r.number FROM "Receipt" r JOIN "Payment" pa ON pa.id = r."paymentId" WHERE r."voidedAt" IS NULL AND pa.status <> 'COMPLETED'`,
  },
  {
    key: "active_lease_on_free_unit",
    severity: "error",
    description: "A unit with a current active lease is shown as available",
    sql: `SELECT u.id, u.code, u.status FROM "Unit" u JOIN "Lease" l ON l."unitId" = u.id
          WHERE l.status = 'ACTIVE' AND l."startDate" <= CURRENT_DATE AND l."endDate" >= CURRENT_DATE AND u.status = 'AVAILABLE'`,
  },
  {
    key: "occupied_without_lease",
    severity: "warning",
    description: "A unit is marked occupied but has no active lease",
    sql: `SELECT u.id, u.code FROM "Unit" u WHERE u.status = 'OCCUPIED' AND NOT EXISTS (SELECT 1 FROM "Lease" l WHERE l."unitId" = u.id AND l.status = 'ACTIVE')`,
  },
  {
    key: "active_lease_past_end",
    severity: "warning",
    description: "A lease is still active after its end date (tenant may not have vacated)",
    sql: `SELECT id, code, "endDate" FROM "Lease" WHERE status = 'ACTIVE' AND "endDate" < CURRENT_DATE`,
  },
  {
    key: "expense_cross_org",
    severity: "error",
    description: "Expense is booked to a property, unit or repair of another organization",
    sql: `SELECT e.id, e.code FROM "Expense" e LEFT JOIN "Property" p ON p.id = e."propertyId" LEFT JOIN "Unit" u ON u.id = e."unitId" LEFT JOIN "MaintenanceRequest" m ON m.id = e."maintenanceRequestId"
          WHERE p."organizationId" <> e."organizationId" OR u."organizationId" <> e."organizationId" OR m."organizationId" <> e."organizationId"`,
  },
  {
    key: "repair_cross_org",
    severity: "error",
    description: "Repair request points at a property or unit of another organization",
    sql: `SELECT m.id, m.code FROM "MaintenanceRequest" m JOIN "Property" p ON p.id = m."propertyId" LEFT JOIN "Unit" u ON u.id = m."unitId"
          WHERE p."organizationId" <> m."organizationId" OR u."organizationId" <> m."organizationId" OR u."propertyId" <> m."propertyId"`,
  },
  {
    key: "org_without_admin",
    severity: "error",
    description: "An organization has no active admin, so nobody can manage it",
    sql: `SELECT o.id, o.name FROM "Organization" o WHERE NOT EXISTS (
            SELECT 1 FROM "Membership" mb JOIN "Role" r ON r.id = mb."roleId" WHERE mb."organizationId" = o.id AND mb.status = 'ACTIVE' AND r.key = 'owner')`,
  },
  {
    key: "membership_role_other_org",
    severity: "error",
    description: "A member holds a role defined by another organization",
    sql: `SELECT mb.id FROM "Membership" mb JOIN "Role" r ON r.id = mb."roleId" WHERE r."organizationId" <> mb."organizationId"`,
  },
  {
    key: "negative_money",
    severity: "error",
    description: "A negative or zero amount is stored where money must be positive",
    sql: `SELECT 'payment' AS kind, id FROM "Payment" WHERE amount <= 0 UNION ALL SELECT 'expense', id FROM "Expense" WHERE amount <= 0
          UNION ALL SELECT 'schedule', id FROM "RentSchedule" WHERE "amountDue" < 0 OR "amountPaid" < 0`,
  },
  {
    key: "rls_disabled",
    severity: "error",
    description: "A table can be read through Supabase's public API because row-level security is off",
    sql: `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname <> '_prisma_migrations' AND NOT c.relrowsecurity
            AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')`,
  },
  {
    key: "suspended_still_signed_in",
    severity: "error",
    description: "A suspended organization or person still has a live session (suspending should have signed them out)",
    sql: `SELECT 'organization' AS kind, s."organizationId" AS id FROM "Session" s JOIN "Organization" o ON o.id = s."organizationId"
            WHERE o.status = 'SUSPENDED' AND s."expiresAt" > now()
          UNION ALL SELECT 'user', s."userId" FROM "Session" s JOIN "User" u ON u.id = s."userId" WHERE u."suspendedAt" IS NOT NULL AND s."expiresAt" > now()`,
  },
  {
    key: "suspended_platform_admin",
    severity: "warning",
    description: "A platform admin account is suspended (revoke admin rights with npm run admin:revoke, or reactivate it)",
    sql: `SELECT id, email FROM "User" WHERE "isPlatformAdmin" AND "suspendedAt" IS NOT NULL`,
  },
];
