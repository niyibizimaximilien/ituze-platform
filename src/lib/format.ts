const rwf = new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 });

/** "RWF 1,250,000" */
export function formatRWF(amount: number | null | undefined): string {
  return `RWF ${rwf.format(Math.round(amount ?? 0))}`;
}

/** "1.2M", "850K" for chart axes and tight tiles */
export function formatCompact(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) return `${+(amount / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${+(amount / 1_000).toFixed(0)}K`;
  return String(amount);
}

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Kigali" });
const shortFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Kigali" });

/** "20 Nov 2026" */
export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return dateFmt.format(typeof d === "string" ? new Date(d) : d);
}

export function formatShortDate(d: Date | string): string {
  return shortFmt.format(typeof d === "string" ? new Date(d) : d);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

/** "just now", "5 min ago", "3 h ago", "yesterday", else the date. */
export function timeAgo(d: Date, now = new Date()): string {
  const s = Math.max(0, Math.round((now.getTime() - d.getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 172_800) return "yesterday";
  if (s < 7 * 86_400) return `${Math.floor(s / 86_400)} days ago`;
  return formatDate(d);
}
