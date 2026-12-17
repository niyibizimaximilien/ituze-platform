import { beforeEach, describe, expect, it } from "vitest";
import { db, resetDb } from "../helpers";
import { DomainError, NotFoundError, type ActorContext } from "@/server/auth/context";
import type { TenantActor } from "@/server/auth/current";
import { authenticate, buildActorContext, registerOwner } from "@/server/services/auth";
import { createProperty } from "@/server/services/properties";
import { createUnits } from "@/server/services/units";
import { createTenant } from "@/server/services/tenants";
import { createLease } from "@/server/services/leases";
import { verifyPayment, rejectPayment } from "@/server/services/payments";
import { updateStatus } from "@/server/services/maintenance";
import { listNotifications, getPreferences, usersWith } from "@/server/services/notifications";
import { messageOptions, sendMessage, getConversation } from "@/server/services/messages";
import { acceptTenantLink, getTenantLink, inviteTenant, portalAccess, revokeTenantAccess } from "@/server/services/tenant-access";
import {
  portalConversation, portalHome, portalPayment, portalPayments, portalRepair, reportRepair, sendToManager, submitPayment, tenantMayReadFile,
} from "@/server/services/portal";
import { kigaliToday } from "@/lib/dates";

beforeEach(resetDb);

async function setup() {
  const { user, organization } = await registerOwner({ fullName: "Owner", email: "o@ituze.rw", password: "Kigali2026", organizationName: "Green Homes" });
  const ctx = (await buildActorContext(user.id, organization.id))!;
  const p = await createProperty(ctx, { name: "Green View", address: "Kigali" });
  const [u1, u2] = await createUnits(ctx, p.id, { name: "A", rentAmount: 400_000, status: "AVAILABLE" }, 2);
  const aisha = await createTenant(ctx, { fullName: "Aisha Mwangi", phone: "+250788000001" });
  const bob = await createTenant(ctx, { fullName: "Bob Kayitare", phone: "+250788000002", email: "bob@mail.rw" });
  const start = new Date(Date.UTC(kigaliToday().getUTCFullYear(), kigaliToday().getUTCMonth(), 1));
  const lease = (await createLease(ctx, { tenantId: aisha.id, unitId: u1.id, startDate: start, rentAmount: 400_000 }))!;
  const bobLease = (await createLease(ctx, { tenantId: bob.id, unitId: u2.id, startDate: start, rentAmount: 400_000 }))!;
  return { ctx, p, u1, u2, aisha, bob, lease, bobLease };
}

const tokenOf = (link: string) => new URL(link).searchParams.get("token")!;

async function openAccount(ctx: ActorContext, tenantId: string, password = "Muraho2026"): Promise<TenantActor> {
  const { link } = await inviteTenant(ctx, tenantId);
  const { userId, organizationId } = await acceptTenantLink(tokenOf(link), password);
  return { ...(await buildActorContext(userId, organizationId))!, tenantId };
}

describe("tenant accounts", () => {
  it("opens an account by link; a phone-only tenant signs in with their phone", async () => {
    const { ctx, aisha } = await setup();
    expect((await portalAccess(ctx, aisha.id)).status).toBe("none");
    const { link, emailed } = await inviteTenant(ctx, aisha.id);
    expect(emailed).toBe(false); // no email on file: the manager shares the link
    expect((await portalAccess(ctx, aisha.id)).status).toBe("invited");
    const info = await getTenantLink(tokenOf(link));
    expect(info).toMatchObject({ fullName: "Aisha Mwangi", orgName: "Green Homes", signInWith: "+250788000001" });

    // Before choosing a password, the account can't be signed into.
    expect((await authenticate("0788000001", "Muraho2026")).ok).toBe(false);
    await acceptTenantLink(tokenOf(link), "Muraho2026");
    const login = await authenticate("0788 000 001", "Muraho2026");
    expect(login.ok).toBe(true);
    expect((await portalAccess(ctx, aisha.id)).status).toBe("active");
    // The link is single use.
    await expect(acceptTenantLink(tokenOf(link), "Another2026")).rejects.toThrow(DomainError);
    // Managers hear about it.
    expect((await listNotifications(ctx)).items[0]).toMatchObject({ type: "tenant_joined" });
  });

  it("tenants with an email sign in with it; an email used by another account is refused", async () => {
    const { ctx, bob, aisha } = await setup();
    const t = await openAccount(ctx, bob.id);
    expect(t.roleKey).toBe("tenant");
    expect((await authenticate("bob@mail.rw", "Muraho2026")).ok).toBe(true);
    await db.tenant.update({ where: { id: aisha.id }, data: { email: "o@ituze.rw" } });
    await expect(inviteTenant(ctx, aisha.id)).rejects.toThrow(/already uses this tenant's email/);
  });

  it("closing access signs the tenant out and kills the link; reopening works", async () => {
    const { ctx, aisha } = await setup();
    const t = await openAccount(ctx, aisha.id);
    const { link } = await inviteTenant(ctx, aisha.id); // password reset link for an active account
    await revokeTenantAccess(ctx, aisha.id);
    expect((await portalAccess(ctx, aisha.id)).status).toBe("revoked");
    expect(await buildActorContext(t.userId, t.organizationId)).toBeNull();
    expect(await getTenantLink(tokenOf(link))).toBeNull();
    const again = await openAccount(ctx, aisha.id, "Kigali2027a");
    expect(again.userId).toBe(t.userId);
  });

  it("tenant accounts never appear as staff", async () => {
    const { ctx, aisha } = await setup();
    const t = await openAccount(ctx, aisha.id);
    expect((await usersWith(db, ctx.organizationId, "messages.use")).includes(t.userId)).toBe(false);
    expect((await messageOptions(ctx)).staff.some((s) => s.userId === t.userId)).toBe(false);
    const prefs = (await getPreferences(t)).map((p) => p.type);
    expect(prefs).toContain("payment_update");
    expect(prefs).not.toContain("payment_pending");
  });
});

describe("tenant portal", () => {
  it("shows only the tenant's own records", async () => {
    const { ctx, aisha, bob, bobLease, u2 } = await setup();
    const a = await openAccount(ctx, aisha.id);
    const b = await openAccount(ctx, bob.id);
    const bp = await submitPayment(b, { leaseId: bobLease.id, amount: 100_000, method: "MTN_MOMO", transactionRef: "MP12345", paidAt: kigaliToday() });
    await expect(portalPayment(a, bp.id)).rejects.toThrow(NotFoundError);
    expect((await portalPayments(a)).count).toBe(0);
    await expect(submitPayment(a, { leaseId: bobLease.id, amount: 1000, method: "MTN_MOMO", transactionRef: "MP99999", paidAt: kigaliToday() })).rejects.toThrow(/Choose the lease/);
    const r = await reportRepair(b, { unitId: u2.id, title: "Leaking tap", category: "plumbing", priority: "MEDIUM" });
    await expect(portalRepair(a, r.id)).rejects.toThrow(NotFoundError);
    await expect(reportRepair(a, { unitId: u2.id, title: "Not my unit", category: "other", priority: "LOW" })).rejects.toThrow(DomainError);
    expect(await tenantMayReadFile(a, `${ctx.organizationId}/maintenance/x.jpg`)).toBe(false);
  });

  it("a payment the tenant sends waits for verification, then confirms with a receipt", async () => {
    const { ctx, aisha, lease } = await setup();
    const t = await openAccount(ctx, aisha.id);
    const home = await portalHome(t);
    expect(home.owedNow).toBe(400_000);
    await expect(submitPayment(t, { leaseId: lease.id, amount: 999_999_999, method: "MTN_MOMO", transactionRef: "MP1", paidAt: kigaliToday() })).rejects.toThrow(DomainError);
    const p = await submitPayment(t, { leaseId: lease.id, amount: 400_000, method: "MTN_MOMO", transactionRef: "MP777001", paidAt: kigaliToday() });
    expect((await portalPayment(t, p.id)).payment.status).toBe("PENDING");
    expect((await portalHome(t)).owedNow).toBe(400_000); // not counted until verified
    await expect(submitPayment(t, { leaseId: lease.id, amount: 1000, method: "MTN_MOMO", transactionRef: "MP777001", paidAt: kigaliToday() })).rejects.toThrow(/already/);
    expect((await listNotifications(ctx)).items.some((n) => n.type === "payment_pending")).toBe(true);

    await verifyPayment(ctx, p.id);
    const d = await portalPayment(t, p.id);
    expect(d.payment.status).toBe("COMPLETED");
    expect(d.payment.receipt?.number).toMatch(/^RCPT-/);
    expect((await portalHome(t)).owedNow).toBe(0);
    expect((await listNotifications(t)).items[0]).toMatchObject({ type: "payment_update", link: `/portal/payments/${p.id}` });
  });

  it("a rejected payment tells the tenant why", async () => {
    const { ctx, aisha, lease } = await setup();
    const t = await openAccount(ctx, aisha.id);
    const p = await submitPayment(t, { leaseId: lease.id, amount: 100_000, method: "AIRTEL_MONEY", transactionRef: "AM42", paidAt: kigaliToday() });
    await rejectPayment(ctx, p.id, "No such transaction on our statement");
    expect((await listNotifications(t)).items[0]).toMatchObject({ type: "payment_update", body: "No such transaction on our statement" });
  });

  it("repairs flow to managers and status changes flow back", async () => {
    const { ctx, aisha, u1 } = await setup();
    const t = await openAccount(ctx, aisha.id);
    const r = await reportRepair(t, { unitId: u1.id, title: "No water", category: "plumbing", priority: "URGENT", description: "Since this morning" });
    expect(r.tenantId).toBe(aisha.id);
    expect((await listNotifications(ctx)).items[0]).toMatchObject({ type: "maintenance_new" });
    await updateStatus(ctx, r.id, { to: "APPROVED" });
    const n = (await listNotifications(t)).items[0];
    expect(n).toMatchObject({ type: "repair_update", link: `/portal/repairs/${r.id}` });
    const view = await portalRepair(t, r.id);
    expect(view.request.updates.map((u) => u.toStatus)).toEqual(["SUBMITTED", "APPROVED"]);
  });

  it("messages go both ways with notifications", async () => {
    const { ctx, aisha } = await setup();
    const t = await openAccount(ctx, aisha.id);
    await sendToManager(t, "Muraho, the gate lock is broken");
    const staffNote = (await listNotifications(ctx)).items.find((x) => x.type === "message_new")!;
    expect(staffNote.link).toMatch(/^\/messages\//);
    const convId = staffNote.link!.split("/").pop()!;
    const conv = await getConversation(ctx, convId);
    expect(conv.tenantInApp).toBe(true);
    await sendMessage(ctx, convId, "We'll send someone today");
    expect((await listNotifications(t)).items[0]).toMatchObject({ type: "message_new", link: "/portal/messages" });
    const mine = await portalConversation(t);
    expect(mine.messages.map((m) => [m.body, m.mine])).toEqual([["Muraho, the gate lock is broken", true], ["We'll send someone today", false]]);
  });
});
