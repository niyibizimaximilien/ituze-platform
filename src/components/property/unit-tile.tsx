import { Building } from "lucide-react";
import { cn } from "@/lib/cn";

const tones = ["bg-lavender-200 text-lavender-600", "bg-coral-100 text-coral-500", "bg-info-50 text-info-600", "bg-warning-50 text-warning-600", "bg-success-50 text-success-600", "bg-teal-50 text-teal-600"];

/** Soft coloured building tile used for unit rows (Property Details, Unit Setup). */
/** size 0 = fill the box set by className. */
export function UnitTile({ seed, src, size = 56, className }: { seed: string; src?: string | null; size?: number; className?: string }) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl", tones[h % tones.length], className)} style={size ? { width: size, height: size } : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" /> : <Building style={{ width: size ? size * 0.5 : 64, height: size ? size * 0.5 : 64 }} strokeWidth={1.5} aria-hidden />}
    </span>
  );
}

/** Dot + label status used in unit rows: Occupied / Due Payment / Vacant ... */
export function UnitStatusDot({ status, owing }: { status: string; owing: number }) {
  const s =
    status === "OCCUPIED" && owing > 0 ? { label: "Due Payment", dot: "bg-danger-600" }
    : status === "OCCUPIED" ? { label: "Occupied", dot: "bg-success-600" }
    : status === "RESERVED" ? { label: "Reserved", dot: "bg-violet-600" }
    : status === "UNDER_MAINTENANCE" ? { label: "Maintenance", dot: "bg-warning-600" }
    : status === "INACTIVE" ? { label: "Inactive", dot: "bg-subtle" }
    : { label: "Vacant", dot: "bg-muted" };
  return (
    <span className="inline-flex items-center gap-1.5 text-[15px] text-muted">
      <span className={cn("size-2.5 rounded-full", s.dot)} aria-hidden />
      {s.label}
    </span>
  );
}
