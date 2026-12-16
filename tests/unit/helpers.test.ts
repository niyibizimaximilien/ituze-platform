import { describe, expect, it } from "vitest";
import { normalisePhone, formatPhone } from "@/lib/phone";
import { sniffImage } from "@/server/storage";
import { rentState } from "@/server/services/tenants";
import { reminderText, whatsappLink } from "@/lib/reminders";
import { utcDate } from "@/server/domain/rent";

describe("phone numbers", () => {
  it("normalises Rwandan numbers however they're typed", () => {
    for (const p of ["0788 123 456", "788123456", "+250788123456", "250788123456", "078-812-3456"]) {
      expect(normalisePhone(p)).toMatch(/^\+25078/);
    }
    expect(normalisePhone("0788123456")).toBe("+250788123456");
    expect(normalisePhone("12345")).toBeNull();
    expect(formatPhone("+250788123456")).toBe("+250 788 123 456");
  });
});

describe("image uploads", () => {
  it("trusts file bytes, not the file name", () => {
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))?.type).toBe("image/jpeg");
    expect(sniffImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))?.type).toBe("image/png");
    expect(sniffImage(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
  });
});

describe("rent state for lists", () => {
  const today = utcDate(2026, 11, 16);
  const row = (d: Date, paid = 0) => ({ dueDate: d, amountDue: 500_000, amountPaid: paid, graceDays: 5 });
  it("reads overdue, due today, due soon and paid", () => {
    expect(rentState([row(utcDate(2026, 11, 1))], today)).toEqual({ kind: "overdue", amount: 500_000, days: 15 });
    expect(rentState([row(today)], today)).toEqual({ kind: "due_today", amount: 500_000 });
    expect(rentState([row(utcDate(2026, 11, 21))], today)).toEqual({ kind: "due_in", amount: 500_000, days: 5 });
    expect(rentState([row(utcDate(2027, 0, 16))], today)).toEqual({ kind: "paid" });
    expect(rentState([], today)).toEqual({ kind: "paid" });
    expect(rentState(null, today)).toEqual({ kind: "no_lease" });
  });
});

describe("reminders", () => {
  it("builds a prefilled WhatsApp link", () => {
    const text = reminderText({ tenantName: "Aisha Mwangi", amount: 500_000, unit: "A1", property: "Green View", dueDate: utcDate(2026, 11, 1), overdue: true });
    expect(text).toContain("Muraho Aisha");
    expect(text).toContain("RWF 500,000");
    expect(whatsappLink("+250788123456", text)).toMatch(/^https:\/\/wa\.me\/250788123456\?text=Muraho/);
  });
});
