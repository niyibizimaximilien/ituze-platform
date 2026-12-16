import { scheduleStatus, type ScheduleState } from "../domain/rent";

/**
 * Read helpers over RentSchedule. A schedule row's stored status can lag
 * behind the calendar, so screens work out the live state from the dates and
 * amounts instead.
 */

/** Prisma filter: obligations that still have money owing (paid, waived and cancelled rows excluded). */
export const OPEN_SCHEDULE = { status: { notIn: ["PAID", "WAIVED", "CANCELLED"] as ("PAID" | "WAIVED" | "CANCELLED")[] } };

export type LedgerRow = { dueDate: Date; amountDue: number; amountPaid: number; graceDays: number };

export function liveStatus(r: LedgerRow, today: Date): ScheduleState {
  return scheduleStatus(r, today, r.graceDays);
}

/** Money owed right now: unpaid balance of every obligation whose due date has arrived. */
export function balanceDue(rows: LedgerRow[], today: Date): number {
  return rows.reduce((s, r) => (r.dueDate <= today ? s + Math.max(0, r.amountDue - r.amountPaid) : s), 0);
}

/** The next obligation with money owing (oldest first), or null. */
export function nextOpen<T extends LedgerRow>(rows: T[]): T | null {
  return [...rows].filter((r) => r.amountPaid < r.amountDue).sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())[0] ?? null;
}
