import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ChevronRight, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/cn";
import { IconTile, type Tone } from "./icon-tile";

/** Mobile overview row: icon tile, title + caption, value on the right (Dashboard / Payments Overview). */
export function StatRow({
  icon, tone, title, caption, value, valueClass, href, chevron,
}: { icon: LucideIcon; tone: Tone; title: string; caption?: string; value: React.ReactNode; valueClass?: string; href?: string; chevron?: boolean }) {
  const body = (
    <div className="flex items-center gap-4 rounded-3xl bg-lavender-100/80 px-4 py-3.5">
      <IconTile icon={icon} tone={tone} />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[17px] leading-snug font-medium text-navy-900">{title}</p>
        {caption && <p className="truncate text-sm text-muted">{caption}</p>}
      </div>
      <div className={cn("shrink-0 text-right text-lg font-semibold text-navy-900", valueClass)}>{value}</div>
      {chevron && <ChevronRight className="size-5 text-subtle" aria-hidden />}
    </div>
  );
  return href ? <Link href={href} className="block transition-opacity hover:opacity-90">{body}</Link> : body;
}

/** Desktop KPI card (Payments & Rent Collection, Financial Reports...). */
export function StatCard({
  icon, tone, label, value, delta, deltaLabel, caption, highlight,
}: {
  icon: LucideIcon; tone: Tone; label: string; value: React.ReactNode;
  delta?: number | null; deltaLabel?: string; caption?: React.ReactNode; highlight?: boolean;
}) {
  const up = (delta ?? 0) >= 0;
  return (
    <div className={cn("flex items-start gap-4 rounded-3xl p-5 shadow-card", highlight ? "bg-coral-50" : "bg-white/75")}>
      <IconTile icon={icon} tone={tone} size="md" className="rounded-full" />
      <div className="min-w-0">
        <p className="text-sm text-muted">{label}</p>
        <p className="mt-0.5 truncate text-xl font-semibold text-navy-900 xl:text-[22px]">{value}</p>
        {delta != null && (
          <p className="mt-1 flex items-center gap-1 text-xs text-muted">
            <span className={cn("inline-flex items-center gap-0.5 font-medium", up ? "text-success-600" : "text-danger-600")}>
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
