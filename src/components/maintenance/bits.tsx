import { AirVent, Brush, Bug, Droplets, Hammer, KeyRound, PaintRoller, Plug, Wrench, Zap, type LucideIcon } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { cn } from "@/lib/cn";

const ICONS: Record<string, { icon: LucideIcon; tone: string }> = {
  plumbing: { icon: Droplets, tone: "bg-coral-100 text-coral-500" },
  electrical: { icon: Zap, tone: "bg-warning-50 text-warning-600" },
  hvac: { icon: AirVent, tone: "bg-violet-50 text-violet-600" },
  locks: { icon: KeyRound, tone: "bg-success-50 text-success-700" },
  appliance: { icon: Plug, tone: "bg-info-50 text-info-600" },
  structural: { icon: Hammer, tone: "bg-lavender-200 text-lavender-600" },
  cleaning: { icon: Brush, tone: "bg-teal-50 text-teal-600" },
  pest: { icon: Bug, tone: "bg-warning-50 text-warning-600" },
  painting: { icon: PaintRoller, tone: "bg-coral-100 text-coral-600" },
  other: { icon: Wrench, tone: "bg-lavender-200 text-navy-700" },
};

export function CategoryIcon({ category, size = "md", className }: { category: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const c = ICONS[category] ?? ICONS.other;
  const box = size === "lg" ? "size-16 rounded-2xl" : size === "sm" ? "size-10 rounded-xl" : "size-14 rounded-2xl";
  const ic = size === "lg" ? "size-8" : size === "sm" ? "size-5" : "size-7";
  return <span className={cn("inline-flex shrink-0 items-center justify-center", box, c.tone, className)}><c.icon className={ic} strokeWidth={1.6} /></span>;
}

const STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  SUBMITTED: { label: "Open", tone: "red" },
  PENDING_REVIEW: { label: "In Review", tone: "amber" },
  APPROVED: { label: "Approved", tone: "blue" },
  ASSIGNED: { label: "Assigned", tone: "violet" },
  IN_PROGRESS: { label: "In Progress", tone: "violet" },
  COMPLETED: { label: "Resolved", tone: "green" },
  REJECTED: { label: "Rejected", tone: "gray" },
};
export const statusLabel = (s: string) => STATUS[s]?.label ?? s;

export function MaintBadge({ status, className }: { status: string; className?: string }) {
  const s = STATUS[status] ?? { label: status, tone: "gray" as const };
  return <Badge tone={s.tone} className={className}>{s.label}</Badge>;
}

const PRIORITY: Record<string, { label: string; tone: BadgeTone }> = {
  LOW: { label: "Low", tone: "gray" }, MEDIUM: { label: "Medium", tone: "blue" }, HIGH: { label: "High", tone: "amber" }, URGENT: { label: "Urgent", tone: "red" },
};
export function PriorityBadge({ priority, className }: { priority: string; className?: string }) {
  const p = PRIORITY[priority] ?? { label: priority, tone: "gray" as const };
  return <Badge tone={p.tone} className={className}>{p.label}</Badge>;
}
