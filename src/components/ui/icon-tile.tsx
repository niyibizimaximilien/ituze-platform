import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export type Tone = "coral" | "violet" | "blue" | "amber" | "green" | "teal" | "navy" | "lavender";

export const toneBg: Record<Tone, string> = {
  coral: "bg-coral-100 text-coral-500",
  violet: "bg-violet-50 text-violet-600",
  blue: "bg-info-50 text-info-600",
  amber: "bg-warning-50 text-warning-600",
  green: "bg-success-50 text-success-600",
  teal: "bg-teal-50 text-teal-600",
  navy: "bg-navy-100 text-navy-900",
  lavender: "bg-lavender-200 text-lavender-600",
};

/** The soft rounded-square icon holder used throughout the mockups. */
export function IconTile({ icon: Icon, tone = "violet", size = "md", className }: { icon: LucideIcon; tone?: Tone; size?: "sm" | "md" | "lg"; className?: string }) {
  const box = size === "sm" ? "size-10 rounded-xl" : size === "lg" ? "size-16 rounded-2xl" : "size-12 rounded-2xl";
  const ico = size === "sm" ? "size-5" : size === "lg" ? "size-8" : "size-6";
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center", box, toneBg[tone], className)}>
      <Icon className={ico} strokeWidth={1.75} aria-hidden />
    </span>
  );
}
