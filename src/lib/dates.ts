/** Kigali has no DST (UTC+2), so month boundaries are computed in that offset. */
const KIGALI_OFFSET_MS = 2 * 60 * 60 * 1000;

export function kigaliToday(now = new Date()): Date {
  const local = new Date(now.getTime() + KIGALI_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
}

/** [start, end) of the Kigali calendar month containing `d`, as UTC instants. */
export function monthRange(d = new Date()): { start: Date; end: Date } {
  const local = new Date(d.getTime() + KIGALI_OFFSET_MS);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  return {
    start: new Date(Date.UTC(y, m, 1) - KIGALI_OFFSET_MS),
    end: new Date(Date.UTC(y, m + 1, 1) - KIGALI_OFFSET_MS),
  };
}

export function addMonths(d: Date, n: number): Date {
  const r = new Date(d);
  r.setUTCMonth(r.getUTCMonth() + n);
  return r;
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 86_400_000);
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}
