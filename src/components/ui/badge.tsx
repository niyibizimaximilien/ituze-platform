import { cn } from "@/lib/cn";

export type BadgeTone = "green" | "red" | "amber" | "violet" | "blue" | "gray" | "coral";

const tones: Record<BadgeTone, string> = {
  green: "bg-success-50 text-success-700",
  red: "bg-danger-50 text-danger-600",
  amber: "bg-warning-50 text-warning-600",
  violet: "bg-violet-50 text-violet-600",
  blue: "bg-info-50 text-info-600",
  gray: "bg-lavender-200 text-muted",
  coral: "bg-coral-100 text-coral-600",
};

export function Badge({ tone = "gray", children, className }: { tone?: BadgeTone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap lg:text-[13px]", tones[tone], className)}>
      {children}
    </span>
  );
}

/** Status → label + colour, shared by every list so a status always looks the same. */
export const STATUS_BADGES: Record<string, { label: string; tone: BadgeTone }> = {
  // units
  AVAILABLE: { label: "Vacant", tone: "red" },
  OCCUPIED: { label: "Occupied", tone: "green" },
  RESERVED: { label: "Reserved", tone: "violet" },
  UNDER_MAINTENANCE: { label: "Maintenance", tone: "amber" },
  INACTIVE: { label: "Inactive", tone: "gray" },
  ARCHIVED: { label: "Archived", tone: "gray" },
  // tenants
  PROSPECT: { label: "Prospect", tone: "violet" },
  FORMER: { label: "Former", tone: "gray" },
  BLOCKED: { label: "Blocked", tone: "red" },
  // leases
  DRAFT: { label: "Draft", tone: "gray" },
  PENDING_APPROVAL: { label: "Pending Approval", tone: "violet" },
  ACTIVE: { label: "Active", tone: "green" },
  EXPIRING_SOON: { label: "Expiring Soon", tone: "amber" },
  RENEWAL_DUE: { label: "Pending Renewal", tone: "violet" },
  RENEWED_AHEAD: { label: "Renewed", tone: "blue" },
  EXPIRED: { label: "Expired", tone: "red" },
  TERMINATED: { label: "Terminated", tone: "gray" },
  RENEWED: { label: "Renewed", tone: "blue" },
  // payments & schedules
  PENDING: { label: "Pending", tone: "amber" },
  COMPLETED: { label: "Paid", tone: "green" },
  PAID: { label: "Paid", tone: "green" },
  PARTIAL: { label: "Partial", tone: "amber" },
  DUE: { label: "Due", tone: "red" },
  UPCOMING: { label: "Upcoming", tone: "blue" },
  OVERDUE: { label: "Overdue", tone: "red" },
  FAILED: { label: "Failed", tone: "red" },
  REFUNDED: { label: "Refunded", tone: "blue" },
  REVERSED: { label: "Reversed", tone: "gray" },
  CANCELLED: { label: "Cancelled", tone: "gray" },
  // maintenance
  SUBMITTED: { label: "Open", tone: "red" },
  SUBMITTED_T: { label: "Sent", tone: "amber" }, // a tenant's own request, as the portal shows it
  PENDING_REVIEW: { label: "Pending Review", tone: "amber" },
  APPROVED: { label: "Approved", tone: "green" },
  ASSIGNED: { label: "Assigned", tone: "violet" },
  IN_PROGRESS: { label: "In Progress", tone: "violet" },
  REJECTED: { label: "Rejected", tone: "gray" },
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const s = STATUS_BADGES[status] ?? { label: status, tone: "gray" as const };
  return <Badge tone={s.tone} className={className}>{s.label}</Badge>;
}
