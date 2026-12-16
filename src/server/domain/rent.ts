/**
 * Pure rent rules, no database. Used by the lease and payment services and
 * covered by unit tests (rent.test.ts).
 *
 * Dates are calendar dates represented as UTC-midnight Date objects.
 */

export type Frequency = "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "ANNUAL";

export const MONTHS_PER_PERIOD: Record<Frequency, number> = {
  MONTHLY: 1,
  QUARTERLY: 3,
  SEMI_ANNUAL: 6,
  ANNUAL: 12,
};

export type SchedulePeriod = { periodStart: Date; periodEnd: Date; dueDate: Date; amountDue: number };

const DAY = 86_400_000;

export function utcDate(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m, d));
}

export function toDateOnly(d: Date) {
  return utcDate(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** Same day-of-month n months later, clamped to the month's last day (31 Jan + 1 → 28/29 Feb). */
export function addMonthsClamped(d: Date, n: number, anchorDay = d.getUTCDate()) {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return utcDate(y, m, Math.min(anchorDay, last));
}

/**
 * Rent obligations for a lease. Periods run from the lease start date on its
 * anniversary day; rent is due in advance on each period's first day. A final
 * partial period is prorated by days. `rentAmount` is the monthly rent.
 */
export function buildSchedule(input: {
  startDate: Date;
  endDate: Date; // inclusive last day of the lease
  rentAmount: number;
  frequency: Frequency;
}): SchedulePeriod[] {
  const start = toDateOnly(input.startDate);
  const end = toDateOnly(input.endDate);
  if (end <= start) throw new Error("Lease end date must be after its start date.");
  if (!Number.isInteger(input.rentAmount) || input.rentAmount <= 0) throw new Error("Rent must be a positive whole number.");

  const step = MONTHS_PER_PERIOD[input.frequency];
  const anchor = start.getUTCDate();
  const out: SchedulePeriod[] = [];
  let i = 0;
  let periodStart = start;
  while (periodStart <= end) {
    const nextStart = addMonthsClamped(start, (i + 1) * step, anchor);
    const fullEnd = new Date(nextStart.getTime() - DAY);
    const periodEnd = fullEnd <= end ? fullEnd : end;
    const full = input.rentAmount * step;
    let amountDue = full;
    if (periodEnd < fullEnd) {
      const fullDays = (fullEnd.getTime() - periodStart.getTime()) / DAY + 1;
      const days = (periodEnd.getTime() - periodStart.getTime()) / DAY + 1;
      amountDue = Math.round((full * days) / fullDays);
    }
    out.push({ periodStart, periodEnd, dueDate: periodStart, amountDue });
    i += 1;
    periodStart = nextStart;
  }
  return out;
}

export type OpenObligation = { id: string; dueDate: Date; amountDue: number; amountPaid: number };
export type Allocation = { scheduleId: string; amount: number };

/**
 * Spread a payment over open obligations, oldest due first. Returns the
 * allocations and any amount left over (an overpayment the caller must
 * decide how to handle: refuse it, or hold it as credit).
 */
export function allocatePayment(amount: number, open: OpenObligation[]): { allocations: Allocation[]; unallocated: number } {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("Payment amount must be a positive whole number.");
  let left = amount;
  const allocations: Allocation[] = [];
  for (const o of [...open].sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())) {
    if (left === 0) break;
    const balance = o.amountDue - o.amountPaid;
    if (balance <= 0) continue;
    const take = Math.min(balance, left);
    allocations.push({ scheduleId: o.id, amount: take });
    left -= take;
  }
  return { allocations, unallocated: left };
}

export type ScheduleState = "UPCOMING" | "DUE" | "PARTIAL" | "PAID" | "OVERDUE";

/** Status of one obligation on a given day. */
export function scheduleStatus(o: { dueDate: Date; amountDue: number; amountPaid: number }, today: Date, graceDays: number): ScheduleState {
  if (o.amountPaid >= o.amountDue) return "PAID";
  const overdueFrom = new Date(toDateOnly(o.dueDate).getTime() + graceDays * DAY);
  if (today > overdueFrom) return "OVERDUE";
  if (o.amountPaid > 0) return "PARTIAL";
  return today >= toDateOnly(o.dueDate) ? "DUE" : "UPCOMING";
}

/** Lease display status: an ACTIVE lease ending within the window shows as expiring soon. */
export function leaseDisplayStatus(status: string, endDate: Date, today: Date, windowDays = 30) {
  if (status !== "ACTIVE") return status;
  const days = Math.round((toDateOnly(endDate).getTime() - today.getTime()) / DAY);
  return days >= 0 && days <= windowDays ? "EXPIRING_SOON" : "ACTIVE";
}
