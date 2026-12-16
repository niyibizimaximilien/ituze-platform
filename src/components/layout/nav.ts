import {
  BarChart3, Bell, Building2, CreditCard, FileText, Home, KeyRound, LayoutGrid, MessageSquare,
  Receipt, Settings, UserCog, Users, Wrench, AlertTriangle, type LucideIcon,
} from "lucide-react";
import type { PermissionKey } from "@/server/auth/permissions";

export type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  anyOf: PermissionKey[];
  group: "main" | "admin";
};

/** Single source for desktop sidebar, mobile "More" sheet and route guards. */
export const NAV: NavItem[] = [
  { key: "dashboard", label: "Dashboard", href: "/dashboard", icon: Home, anyOf: ["dashboard.view"], group: "main" },
  { key: "properties", label: "Properties", href: "/properties", icon: Building2, anyOf: ["properties.view"], group: "main" },
  { key: "units", label: "Units", href: "/units", icon: LayoutGrid, anyOf: ["units.view"], group: "main" },
  { key: "tenants", label: "Tenants", href: "/tenants", icon: Users, anyOf: ["tenants.view"], group: "main" },
  { key: "leases", label: "Leases", href: "/leases", icon: FileText, anyOf: ["leases.view"], group: "main" },
  { key: "payments", label: "Rent & Payments", href: "/payments", icon: CreditCard, anyOf: ["payments.view"], group: "main" },
  { key: "arrears", label: "Arrears", href: "/arrears", icon: AlertTriangle, anyOf: ["arrears.view"], group: "main" },
  { key: "maintenance", label: "Maintenance", href: "/maintenance", icon: Wrench, anyOf: ["maintenance.view", "maintenance.work"], group: "main" },
  { key: "expenses", label: "Expenses", href: "/expenses", icon: Receipt, anyOf: ["expenses.view"], group: "main" },
  { key: "reports", label: "Reports", href: "/reports", icon: BarChart3, anyOf: ["reports.view"], group: "main" },
  { key: "messages", label: "Messages", href: "/messages", icon: MessageSquare, anyOf: ["messages.use"], group: "main" },
  { key: "notifications", label: "Notifications", href: "/notifications", icon: Bell, anyOf: [], group: "admin" },
  { key: "team", label: "Team & Roles", href: "/team", icon: UserCog, anyOf: ["team.view"], group: "admin" },
  { key: "settings", label: "Settings", href: "/settings", icon: Settings, anyOf: [], group: "admin" },
];

/** Mobile bottom bar from the Tenant Profile mockup: four coloured tiles plus "More". */
export const BOTTOM_TABS: { key: string; label: string; href: string; icon: LucideIcon; tile: string }[] = [
  { key: "dashboard", label: "Home", href: "/dashboard", icon: Home, tile: "bg-coral-500" },
  { key: "properties", label: "Properties", href: "/properties", icon: Building2, tile: "bg-[#7b4dff]" },
  { key: "tenants", label: "Tenants", href: "/tenants", icon: Users, tile: "bg-[#3d7bff]" },
  { key: "payments", label: "Payments", href: "/payments", icon: CreditCard, tile: "bg-[#ff9a1f]" },
];

export const MORE_ICON = KeyRound;

export function visibleNav(permissions: ReadonlySet<string>) {
  return NAV.filter((n) => n.anyOf.length === 0 || n.anyOf.some((p) => permissions.has(p)));
}
