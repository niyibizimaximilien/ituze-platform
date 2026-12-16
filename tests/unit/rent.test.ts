import { describe, expect, it } from "vitest";
import { addMonthsClamped, allocatePayment, buildSchedule, leaseDisplayStatus, scheduleStatus, utcDate } from "@/server/domain/rent";

describe("buildSchedule", () => {
  it("creates 12 monthly periods for a one-year lease", () => {
    const s = buildSchedule({ startDate: utcDate(2026, 0, 1), endDate: utcDate(2026, 11, 31), rentAmount: 500_000, frequency: "MONTHLY" });
    expect(s).toHaveLength(12);
    expect(s[0]).toMatchObject({ periodStart: utcDate(2026, 0, 1), periodEnd: utcDate(2026, 0, 31), dueDate: utcDate(2026, 0, 1), amountDue: 500_000 });
    expect(s[11].periodEnd).toEqual(utcDate(2026, 11, 31));
    expect(s.reduce((a, p) => a + p.amountDue, 0)).toBe(6_000_000);
  });

  it("keeps the anniversary day across short months", () => {
    const s = buildSchedule({ startDate: utcDate(2026, 0, 31), endDate: utcDate(2026, 4, 30), rentAmount: 300_000, frequency: "MONTHLY" });
    expect(s.map((p) => p.periodStart.toISOString().slice(0, 10))).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });

  it("prorates a final partial period by days", () => {
    const s = buildSchedule({ startDate: utcDate(2026, 0, 1), endDate: utcDate(2026, 1, 14), rentAmount: 280_000, frequency: "MONTHLY" });
    expect(s).toHaveLength(2);
    expect(s[1].amountDue).toBe(140_000); // 14 of 28 days
  });

  it("bills quarterly leases three months at a time", () => {
    const s = buildSchedule({ startDate: utcDate(2026, 0, 1), endDate: utcDate(2026, 11, 31), rentAmount: 100_000, frequency: "QUARTERLY" });
    expect(s).toHaveLength(4);
    expect(s[0].amountDue).toBe(300_000);
  });

  it("rejects invalid leases", () => {
    expect(() => buildSchedule({ startDate: utcDate(2026, 5, 1), endDate: utcDate(2026, 4, 1), rentAmount: 1, frequency: "MONTHLY" })).toThrow();
    expect(() => buildSchedule({ startDate: utcDate(2026, 0, 1), endDate: utcDate(2026, 4, 1), rentAmount: 0, frequency: "MONTHLY" })).toThrow();
  });
});

describe("addMonthsClamped", () => {
  it("clamps to the end of February in leap years", () => {
    expect(addMonthsClamped(utcDate(2028, 0, 31), 1)).toEqual(utcDate(2028, 1, 29));
  });
});

describe("allocatePayment", () => {
  const open = [
    { id: "feb", dueDate: utcDate(2026, 1, 1), amountDue: 500_000, amountPaid: 0 },
    { id: "jan", dueDate: utcDate(2026, 0, 1), amountDue: 500_000, amountPaid: 200_000 },
    { id: "mar", dueDate: utcDate(2026, 2, 1), amountDue: 500_000, amountPaid: 0 },
  ];

  it("pays the oldest balance first", () => {
    expect(allocatePayment(300_000, open)).toEqual({ allocations: [{ scheduleId: "jan", amount: 300_000 }], unallocated: 0 });
  });

  it("covers several periods with one payment", () => {
    const r = allocatePayment(1_000_000, open);
    expect(r.allocations).toEqual([
      { scheduleId: "jan", amount: 300_000 },
      { scheduleId: "feb", amount: 500_000 },
      { scheduleId: "mar", amount: 200_000 },
    ]);
    expect(r.unallocated).toBe(0);
  });

  it("reports an overpayment instead of hiding it", () => {
    expect(allocatePayment(2_000_000, open).unallocated).toBe(700_000);
  });

  it("refuses zero or fractional amounts", () => {
    expect(() => allocatePayment(0, open)).toThrow();
    expect(() => allocatePayment(10.5, open)).toThrow();
  });
});

describe("scheduleStatus", () => {
  const o = { dueDate: utcDate(2026, 0, 1), amountDue: 100, amountPaid: 0 };
  it("moves from upcoming to due to overdue after the grace period", () => {
    expect(scheduleStatus(o, utcDate(2025, 11, 30), 5)).toBe("UPCOMING");
    expect(scheduleStatus(o, utcDate(2026, 0, 3), 5)).toBe("DUE");
    expect(scheduleStatus(o, utcDate(2026, 0, 7), 5)).toBe("OVERDUE");
  });
  it("marks partial and paid", () => {
    expect(scheduleStatus({ ...o, amountPaid: 50 }, utcDate(2026, 0, 2), 5)).toBe("PARTIAL");
    expect(scheduleStatus({ ...o, amountPaid: 100 }, utcDate(2026, 5, 1), 5)).toBe("PAID");
  });
});

describe("leaseDisplayStatus", () => {
  it("flags active leases ending within the window", () => {
    expect(leaseDisplayStatus("ACTIVE", utcDate(2026, 0, 20), utcDate(2026, 0, 1))).toBe("EXPIRING_SOON");
    expect(leaseDisplayStatus("ACTIVE", utcDate(2026, 5, 20), utcDate(2026, 0, 1))).toBe("ACTIVE");
    expect(leaseDisplayStatus("TERMINATED", utcDate(2026, 0, 20), utcDate(2026, 0, 1))).toBe("TERMINATED");
  });
});
