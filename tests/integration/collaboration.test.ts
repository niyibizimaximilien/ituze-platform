import { beforeEach, describe, expect, it } from "vitest";
import { db, resetDb } from "../helpers";
import { DomainError, ForbiddenError, type ActorContext } from "@/server/auth/context";
import { acceptInvitation, buildActorContext, registerOwner } from "@/server/services/auth";
import { createProperty } from "@/server/services/properties";
import { createUnits } from "@/server/services/units";
import { createTenant } from "@/server/services/tenants";
import { createLease } from "@/server/services/leases";
import { recordPayment } from "@/server/services/payments";
import { createRequest } from "@/server/services/maintenance";
import { listNotifications, markAllRead, openNotification, savePreferences } from "@/server/services/notifications";
import { getConversation, listConversations, sendMessage, startConversation } from "@/server/services/messages";
import { deleteRole, getRole, invite, listTeam, saveRole, setMemberStatus, updateMember } from "@/server/services/team";
import { orgSettings, updateSettings } from "@/server/services/settings";
import { globalSearch } from "@/server/services/search";
import { kigaliToday } from "@/lib/dates";

beforeEach(resetDb);

async function setup() {
  const { user, organization } = await registerOwner({ fullName: "Owner", email: "o@ituze.rw", password: "Kigali2026", organizationName: "Org" });
  const ctx = (await buildActorContext(user.id, organization.id))!;
  const p = await createProperty(ctx, { name: "Green View", address: "Kigali" });
  const [u1] = await createUnits(ctx, p.id, { name: "A", rentAmount: 400_000, status: "AVAILABLE" }, 2);
  return { ctx, p, u1 };
}

async function staff(ctx: ActorContext, roleKey: string, email: string) {
  const role = await db.role.findFirstOrThrow({ where: { organizationId: ctx.organizationId, key: roleKey } });
  const user = await db.user.create({ data: { email, fullName: email.split("@")[0], passwordHash: "x" } });
  const m = await db.membership.create({ data: { organizationId: ctx.organizationId, userId: user.id, roleId: role.id } });
  return { ctx: (await buildActorContext(user.id, ctx.organizationId))!, membershipId: m.id, userId: user.id };
}

describe("notifications", () => {
  it("a payment from staff who can't verify alerts the verifiers; prefs can mute a type", async () => {
    const { ctx, u1 } = await setup();
    const tenant = await createTenant(ctx, { fullName: "Aisha Mwangi", phone: "+250788000001" });
    const lease = (await createLease(ctx, { tenantId: tenant.id, unitId: u1.id, startDate: kigaliToday(), rentAmount: 400_000 }))!;
    const pm = await staff(ctx, "property_manager", "pm@ituze.rw");
    await recordPayment(pm.ctx, { leaseId: lease.id, amount: 100_000, method: "CASH", paidAt: new Date() });
    const mine = await listNotifications(ctx);
    expect(mine.unread).toBe(1);
    expect(mine.items[0]).toMatchObject({ type: "payment_pending" });
    expect(await openNotification(ctx, mine.items[0].id)).toMatch(/^\/payments\//);
    expect((await listNotifications(ctx)).unread).toBe(0);
    // Someone else can't open my alert.
    expect(await openNotification(pm.ctx, mine.items[0].id)).toBeNull();

    await savePreferences(ctx, new Set(["payment_received"])); // turn everything else off
    await recordPayment(pm.ctx, { leaseId: lease.id, amount: 50_000, method: "CASH", paidAt: new Date() });
    expect((await listNotifications(ctx)).unread).toBe(0);
  });

  it("new repairs alert managers but not the reporter", async () => {
    const { ctx, p } = await setup();
    const pm = await staff(ctx, "property_manager", "pm@ituze.rw");
    await createRequest(pm.ctx, { propertyId: p.id, title: "Leak", category: "plumbing", priority: "HIGH" });
    expect((await listNotifications(ctx)).items.map((n) => n.type)).toEqual(["maintenance_new"]);
    expect((await listNotifications(pm.ctx)).total).toBe(0);
    expect(await markAllRead(ctx)).toBe(1);
  });
});

describe("messages", () => {
  it("reuses one thread per tenant and tracks unread per person", async () => {
    const { ctx } = await setup();
    const tenant = await createTenant(ctx, { fullName: "Aisha Mwangi", phone: "+250788000001" });
    const a = await startConversation(ctx, { tenantId: tenant.id, body: "Hello Aisha" });
    const b = await startConversation(ctx, { tenantId: tenant.id, body: "Second note" });
    expect(b.id).toBe(a.id);
    const pm = await staff(ctx, "property_manager", "pm@ituze.rw");
    // Managers see tenant threads; it's unread for them.
    expect((await listConversations(pm.ctx)).find((c) => c.id === a.id)?.unread).toBe(true);
    await getConversation(pm.ctx, a.id);
    expect((await listConversations(pm.ctx, { filter: "unread" }))).toHaveLength(0);
    await sendMessage(pm.ctx, a.id, "I'll call her");
    expect((await listConversations(ctx)).find((c) => c.id === a.id)?.unread).toBe(true);
    await expect(startConversation(ctx, { tenantId: tenant.id, body: "  " })).rejects.toThrow(DomainError);
  });

  it("team threads are private to their members", async () => {
    const { ctx } = await setup();
    const pm = await staff(ctx, "property_manager", "pm@ituze.rw");
    const pm2 = await staff(ctx, "property_manager", "pm2@ituze.rw");
    const c = await startConversation(ctx, { memberIds: [pm.userId], subject: "Rent day", body: "Ready?" });
    expect((await listConversations(pm.ctx)).map((x) => x.id)).toContain(c.id);
    expect((await listConversations(pm2.ctx)).map((x) => x.id)).not.toContain(c.id);
    await expect(getConversation(pm2.ctx, c.id)).rejects.toThrow();
    await expect(sendMessage(pm2.ctx, c.id, "hi")).rejects.toThrow();
  });
});

describe("team and roles", () => {
  it("invites, joins, changes role and access, deactivates (signing them out)", async () => {
    const { ctx, p } = await setup();
    const roles = await db.role.findMany({ where: { organizationId: ctx.organizationId } });
    const fin = roles.find((r) => r.key === "finance")!;
    const { link } = await invite(ctx, { email: "eric@ituze.rw", fullName: "Eric N", roleId: fin.id, propertyIds: [p.id] });
    const token = link.split("/invite/")[1];
    const joined = await acceptInvitation(token, { fullName: "Eric N", password: "Kigali2026" });
    const eric = (await buildActorContext(joined.userId, ctx.organizationId))!;
    expect(eric.propertyIds).toEqual([p.id]);
    expect((await listNotifications(ctx)).items[0].type).toBe("team_joined");

    const pmRole = roles.find((r) => r.key === "property_manager")!;
    await updateMember(ctx, eric.membershipId, { roleId: pmRole.id, allProperties: true, propertyIds: [] });
    expect((await buildActorContext(joined.userId, ctx.organizationId))!.roleKey).toBe("property_manager");

    await db.session.create({ data: { id: "s1", userId: joined.userId, organizationId: ctx.organizationId, expiresAt: new Date(Date.now() + 1e7) } });
    await setMemberStatus(ctx, eric.membershipId, "DEACTIVATED");
    expect(await db.session.count({ where: { userId: joined.userId } })).toBe(0);
    expect(await buildActorContext(joined.userId, ctx.organizationId)).toBeNull();
    expect((await listTeam(ctx)).members).toHaveLength(2);
  });

  it("keeps at least one admin and stops self-demotion", async () => {
    const { ctx } = await setup();
    const pmRole = await db.role.findFirstOrThrow({ where: { organizationId: ctx.organizationId, key: "property_manager" } });
    await expect(updateMember(ctx, ctx.membershipId, { roleId: pmRole.id, allProperties: true, propertyIds: [] })).rejects.toThrow(/own role/);
    await expect(setMemberStatus(ctx, ctx.membershipId, "DEACTIVATED")).rejects.toThrow(/yourself/);
    const pm = await staff(ctx, "property_manager", "pm@ituze.rw");
    await expect(updateMember(pm.ctx, ctx.membershipId, { roleId: pmRole.id, allProperties: true, propertyIds: [] })).rejects.toThrow(ForbiddenError);
  });

  it("custom roles: create, edit (rights apply at once), delete; admin role locked", async () => {
    const { ctx } = await setup();
    const agent = await saveRole(ctx, null, { name: "Agent", permissions: ["dashboard.view", "units.view", "tenants.view", "tenants.manage"] });
    expect(agent.key).toBe("custom_agent");
    await expect(saveRole(ctx, null, { name: "agent", permissions: ["units.view"] })).rejects.toThrow(/already/);
    const u = await db.user.create({ data: { email: "a@ituze.rw", fullName: "Agent A", passwordHash: "x" } });
    const m = await db.membership.create({ data: { organizationId: ctx.organizationId, userId: u.id, roleId: agent.id } });
    expect((await buildActorContext(u.id, ctx.organizationId))!.permissions.has("tenants.manage")).toBe(true);
    await saveRole(ctx, agent.id, { name: "Agent", permissions: ["units.view"] });
    expect((await buildActorContext(u.id, ctx.organizationId))!.permissions.has("tenants.manage")).toBe(false);
    await expect(deleteRole(ctx, agent.id)).rejects.toThrow(/Move everyone/);
    await db.membership.delete({ where: { id: m.id } });
    await deleteRole(ctx, agent.id);

    const owner = await db.role.findFirstOrThrow({ where: { organizationId: ctx.organizationId, key: "owner" } });
    expect((await getRole(ctx, owner.id)).locked).toBe(true);
    await expect(saveRole(ctx, owner.id, { name: "Admin", permissions: ["units.view"] })).rejects.toThrow(DomainError);
    await expect(saveRole(ctx, null, { name: "Empty", permissions: ["portal.self"] })).rejects.toThrow(/at least one/);
  });
});

describe("settings and search", () => {
  it("org grace days become the default for new leases", async () => {
    const { ctx, u1 } = await setup();
    await updateSettings(ctx, { gracePeriodDays: 9, payment: { momoNumber: "0788123456", momoName: "Org Ltd" } });
    const s = await orgSettings(ctx.organizationId);
    expect(s.gracePeriodDays).toBe(9);
    expect(s.payment.momoNumber).toMatch(/^\+250788123456$/);
    await expect(updateSettings(ctx, { payment: { momoNumber: "12" } })).rejects.toThrow(DomainError);
    const tenant = await createTenant(ctx, { fullName: "Aisha", phone: "+250788000001" });
    const lease = (await createLease(ctx, { tenantId: tenant.id, unitId: u1.id, startDate: kigaliToday(), rentAmount: 1000 }))!;
    expect(lease.gracePeriodDays).toBe(9);
  });

  it("search respects permissions and property access", async () => {
    const { ctx, p } = await setup();
    const other = await createProperty(ctx, { name: "Green Hills", address: "Kigali" });
    const r = await globalSearch(ctx, "green");
    expect(r!.properties.map((x) => x.name).sort()).toEqual(["Green Hills", "Green View"]);
    const tech = await staff(ctx, "maintenance", "t@ituze.rw");
    expect((await globalSearch(tech.ctx, "green"))!.tenants).toEqual([]);
    const scoped = { ...ctx, propertyIds: [p.id] } as ActorContext;
    expect((await globalSearch(scoped, "green"))!.properties.map((x) => x.id)).toEqual([p.id]);
    expect(other.id).toBeTruthy();
    expect(await globalSearch(ctx, "g")).toBeNull();
  });
});
