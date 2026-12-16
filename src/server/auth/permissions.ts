/**
 * Permission catalogue and the default permissions of each system role.
 * Roles live in the database per organization, so an owner can edit them or
 * add custom roles (e.g. "Agent"); this file is the seed and the source of
 * truth for which permission keys exist.
 */

export const PERMISSIONS = {
  // Dashboard & reports
  "dashboard.view": { module: "dashboard", description: "View the portfolio dashboard" },
  "reports.view": { module: "reports", description: "View financial and occupancy reports" },
  "reports.export": { module: "reports", description: "Export reports to PDF or Excel" },

  // Properties & units
  "properties.view": { module: "properties", description: "View properties" },
  "properties.manage": { module: "properties", description: "Add and edit properties" },
  "properties.archive": { module: "properties", description: "Archive or deactivate properties" },
  "units.view": { module: "units", description: "View rental units" },
  "units.manage": { module: "units", description: "Add and edit rental units" },

  // Tenants
  "tenants.view": { module: "tenants", description: "View tenants" },
  "tenants.manage": { module: "tenants", description: "Register and edit tenants" },
  "tenants.view_sensitive": { module: "tenants", description: "See full national ID numbers and documents" },

  // Leases
  "leases.view": { module: "leases", description: "View leases" },
  "leases.manage": { module: "leases", description: "Create, edit and renew leases" },
  "leases.approve": { module: "leases", description: "Approve leases and activate them" },
  "leases.terminate": { module: "leases", description: "Terminate leases" },

  // Payments & arrears
  "payments.view": { module: "payments", description: "View payments and receipts" },
  "payments.record": { module: "payments", description: "Record rent payments" },
  "payments.verify": { module: "payments", description: "Verify, reverse or refund payments" },
  "arrears.view": { module: "arrears", description: "View outstanding rent" },
  "arrears.follow_up": { module: "arrears", description: "Log follow-ups and send reminders" },

  // Maintenance
  "maintenance.view": { module: "maintenance", description: "View all maintenance requests" },
  "maintenance.create": { module: "maintenance", description: "Create maintenance requests" },
  "maintenance.assign": { module: "maintenance", description: "Review, approve, reject and assign requests" },
  "maintenance.work": { module: "maintenance", description: "Update progress on assigned requests" },

  // Expenses
  "expenses.view": { module: "expenses", description: "View expenses" },
  "expenses.record": { module: "expenses", description: "Record expenses" },
  "expenses.approve": { module: "expenses", description: "Approve or reject expenses" },

  // Communication
  "messages.use": { module: "messages", description: "Send and read tenant messages" },

  // Administration
  "team.view": { module: "team", description: "View team members" },
  "team.manage": { module: "team", description: "Invite, deactivate and assign staff" },
  "roles.manage": { module: "team", description: "Edit roles and permissions" },
  "org.manage": { module: "settings", description: "Edit organization and payment settings" },
  "audit.view": { module: "settings", description: "View the audit log" },

  // Tenant portal
  "portal.self": { module: "portal", description: "See own lease, payments and requests" },
} as const satisfies Record<string, { module: string; description: string }>;

export type PermissionKey = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as PermissionKey[];

export type SystemRoleKey = "owner" | "property_manager" | "finance" | "maintenance" | "tenant";

export const SYSTEM_ROLES: Record<
  SystemRoleKey,
  { name: string; description: string; permissions: PermissionKey[] }
> = {
  owner: {
    name: "Admin",
    description: "Property owner or main administrator. Full access.",
    permissions: ALL_PERMISSIONS.filter((p) => p !== "portal.self"),
  },
  property_manager: {
    name: "Property Manager",
    description: "Runs assigned properties: units, tenants, leases, maintenance.",
    permissions: [
      "dashboard.view", "reports.view",
      "properties.view", "properties.manage", "units.view", "units.manage",
      "tenants.view", "tenants.manage", "tenants.view_sensitive",
      "leases.view", "leases.manage",
      "payments.view", "payments.record", "arrears.view", "arrears.follow_up",
      "maintenance.view", "maintenance.create", "maintenance.assign",
      "expenses.view", "expenses.record",
      "messages.use", "team.view",
    ],
  },
  finance: {
    name: "Finance Officer",
    description: "Records and verifies payments, expenses and reports.",
    permissions: [
      "dashboard.view", "reports.view", "reports.export",
      "properties.view", "units.view", "tenants.view", "leases.view",
      "payments.view", "payments.record", "payments.verify",
      "arrears.view", "arrears.follow_up",
      "expenses.view", "expenses.record", "expenses.approve",
      "maintenance.view",
    ],
  },
  maintenance: {
    name: "Maintenance Staff",
    description: "Works on assigned maintenance requests.",
    permissions: ["maintenance.work", "maintenance.create", "expenses.record", "properties.view", "units.view"],
  },
  tenant: {
    name: "Tenant",
    description: "Tenant portal: own lease, payments, receipts and requests.",
    permissions: ["portal.self", "maintenance.create", "messages.use"],
  },
};

export function isPermissionKey(value: string): value is PermissionKey {
  return value in PERMISSIONS;
}
