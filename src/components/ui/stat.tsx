import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ChevronRight, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/cn";
import { IconTile, type Tone } from "./icon-tile";

/** Mobile overview row: icon tile, title + caption, value on the right (Dashboard / Payments Overview). */
export function StatRow({
  icon, tone, title, caption, value, valueClass, href, chevron,
}: { icon: LucideIcon; tone: Tone; title: string; caption?: string; value: React.ReactNode; valueClass?: string; href?: string; chevron?: boolean }) {
  // Label on top, figure underneath: long amounts never squeeze the label onto three lines.
  const size = valueClass?.replace(/\btext-(xs|sm|base|lg|xl)\b/g, "") ?? "";
  const body = (
    <div className="flex items-center gap-3.5 rounded-3xl bg-white/85 px-4 py-3.5 shadow-card">
      <IconTile icon={icon} tone={tone} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-muted"><span className="font-medium text-navy-700">{title}</span>{caption && <span> · {caption}</span>}</p>
        <div className={cn("truncate text-xl leading-tight font-semibold text-navy-900", size)}>{value}</div>
      </div>
      {(chevron || href) && <ChevronRight className="size-5 shrink-0 text-subtle" aria-hidden />}
    </div>
  );
  return href ? <Link href={href} className="block transition-opacity hover:opacity-90">{body}</Link> : body;
}

/** Desktop KPI card (Payments & Rent Collection, Financial Reports...). */
export function StatCard({
  icon, tone, label, value, delta, deltaLabel, caption, highlight, inverse, compact,
}: {
  icon: LucideIcon; tone: Tone; label: string; value: React.ReactNode;
  delta?: number | null; deltaLabel?: string; caption?: React.ReactNode; highlight?: boolean;
  /** A rise is bad news (expenses, outstanding balance): colour it red. */
  inverse?: boolean;
  /** Five-across rows (Financial Reports): smaller icon and figure. */
  compact?: boolean;
}) {
  const up = (delta ?? 0) >= 0;
  const good = inverse ? !up || delta === 0 : up;
  return (
    <div className={cn("flex items-start rounded-3xl shadow-card", compact ? "flex-col gap-3 p-4" : "gap-4 p-5", highlight ? "bg-coral-50" : "bg-white/75")}>
      <IconTile icon={icon} tone={tone} size={compact ? "sm" : "md"} className="rounded-full" />
      <div className="w-full min-w-0">
        <p className="text-sm text-muted">{label}</p>
        <p className={cn("mt-0.5 truncate font-semibold text-navy-900", compact ? "text-lg" : "text-xl xl:text-[22px]")}>{value}</p>
        {delta != null && (
          <p className="mt-1 flex items-center gap-1 text-xs text-muted">
            <span className={cn("inline-flex items-center gap-0.5 font-medium", good ? "text-success-600" : "text-danger-600")}>
              {up ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
              {up ? "+" : ""}{delta}%
            </span>
            {deltaLabel}
          </p>
        )}
        {caption && <p className="mt-1 text-xs text-muted">{caption}</p>}
      </div>
    </div>
  );
}
