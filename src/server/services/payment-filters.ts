import { addDays, kigaliToday, monthRange } from "@/lib/dates";
import type { PaymentFilter } from "./payments";

export type HistorySearch = { q?: string; status?: string; method?: string; period?: string; from?: string; to?: string; page?: string };

const KIGALI = 2 * 3600_000;
const dayStart = (d: Date) => new Date(d.getTime() - KIGALI); // Kigali midnight as a UTC instant
const parse = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : undefined);

/** Turn history URL params into a payment filter. Dates are Kigali calendar days. */
export function historyFilter(sp: HistorySearch): PaymentFilter {
  const today = kigaliToday();
  let from: Date | undefined;
  let to: Date | undefined;
  if (sp.period === "today") from = dayStart(today);
  else if (sp.period === "week") from = dayStart(addDays(today, -6));
  else if (sp.period === "month") from = monthRange().start;
  const f = parse(sp.from);
  const t = parse(sp.to);
  if (f) from = dayStart(f);
  if (t) to = dayStart(addDays(t, 1));
  const status = ["PENDING", "COMPLETED", "FAILED", "REVERSED", "REFUNDED", "CANCELLED"].includes(sp.status ?? "") ? sp.status : undefined;
  return { q: sp.q?.trim() || undefined, status, method: sp.method || undefined, from, to };
}
