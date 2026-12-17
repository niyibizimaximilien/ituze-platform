import { Briefcase, Building, FileText, Landmark, MoreHorizontal, ShieldCheck, Sparkles, Umbrella, Wrench, Zap, type LucideIcon } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { cn } from "@/lib/cn";

const ICONS: Record<string, { icon: LucideIcon; tone: string }> = {
  maintenance: { icon: Wrench, tone: "bg-coral-100 text-coral-500" },
  utilities: { icon: Zap, tone: "bg-warning-50 text-warning-600" },
  security: { icon: ShieldCheck, tone: "bg-info-50 text-info-600" },
  cleaning: { icon: Sparkles, tone: "bg-teal-50 text-teal-600" },
  taxes: { icon: Landmark, tone: "bg-violet-50 text-violet-600" },
  management: { icon: Building, tone: "bg-lavender-200 text-lavender-600" },
  administrative: { icon: Briefcase, tone: "bg-lavender-200 text-navy-700" },
  insurance: { icon: Umbrella, tone: "bg-success-50 text-success-700" },
  other: { icon: MoreHorizontal, tone: "bg-lavender-200 text-navy-700" },
};

export function ExpenseIcon({ category, className }: { category: string; className?: string }) {
  const c = ICONS[category] ?? { icon: FileText, tone: "bg-lavender-200 text-navy-700" };
  return <span className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-xl", c.tone, className)}><c.icon className="size-4.5" strokeWidth={1.8} /></span>;
}

const STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  PENDING: { label: "Pending", tone: "amber" }, APPROVED: { label: "Approved", tone: "green" }, REJECTED: { label: "Rejected", tone: "red" }, VOID: { label: "Void", tone: "gray" },
};
export function ExpenseBadge({ status, className }: { status: string; className?: string }) {
  const s = STATUS[status] ?? { label: status, tone: "gray" as const };
  return <Badge tone={s.tone} className={className}>{s.label}</Badge>;
}
