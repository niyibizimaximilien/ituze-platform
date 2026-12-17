import { beforeEach, describe, expect, it } from "vitest";
import { db, resetDb } from "../helpers";
import { DomainError, ForbiddenError } from "@/server/auth/context";
import { hashPassword } from "@/server/auth/password";
import { createSession, validateSessionToken } from "@/server/auth/session";
import { authenticate, buildActorContext, getInvitation, inviteMember, registerOwner, resetPassword } from "@/server/services/auth";
import {
  getOrganizationForAdmin, getUserForAdmin, listOrganizations, listPlatformAudit, listUsers, platformOverview,
  reactivateOrganization, reactivateUser, suspendOrganization, suspendUser,
} from "@/server/services/platform";
import { grantPlatformAdmin, listPlatformAdmins, revokePlatformAdmin } from "@/server/services/platform-admins";

const PASS = "Kigali2026";

async function org(name: string, email: string) {
  return registerOwner({ fullName: `${name} Owner`, email, password: PASS, organizationName: name });
}

/** A tenant portal login in an organization. */
async function tenantLogin(organizationId: string, email: string) {
  const role = await db.role.findUniqueOrThrow({ where: { organizationId_key: { organizationId, key: "tenant" } } });
  const user = await db.user.create({ data: { email, fullName: "Tenant Person", passwordHash: await hashPassword(PASS) } });
  await db.membership.create({ data: { organizationId, userId: user.id, roleId: role.id } });
  return user;
}

async function makeAdmin(email = "root@ituze.rw") {
  const { user } = await org("Admin Home", email);
  await grantPlatformAdmin(email);
  return { userId: user.id };
}

beforeEach(resetDb);

describe("only platform admins reach the console services", () => {
  it("refuses an organization owner, however powerful inside their organization", async () => {
    const { user, organization } = await org("Ituze Homes", "owner@ituze.rw");
    const owner = { userId: user.id };
    await expect(platformOverview(owner)).rejects.toThrow(ForbiddenError);
    await expect(listOrganizations(owner)).rejects.toThrow(ForbiddenError);
    await expect(suspendOrganization(owner, organization.id, "Trying to suspend")).rejects.toThrow(ForbiddenError);
    await expect(suspendUser(owner, user.id, "Trying to suspend")).rejects.toThrow(ForbiddenError);
  });

  it("stops working the moment admin rights are revoked", async () => {
    const admin = await makeAdmin();
    await platformOverview(admin);
    const { token } = await createSession(db, { userId: admin.userId, organizationId: null });
    await revokePlatformAdmin("root@ituze.rw");
    await expect(platformOverview(admin)).rejects.toThrow(ForbiddenError);
    expect(await validateSessionToken(db, token)).toBeNull(); // console sessions ended
  });
});

describe("suspending an organization", () => {
  it("signs its staff and tenants out, refuses their sign-in with a clear reason, and keeps the data", async () => {
    const admin = await makeAdmin();
    const { user: owner, organization } = await org("Late Payers Ltd", "late@ituze.rw");
    const tenant = await tenantLogin(organization.id, "tenant@late.rw");
    const staffSession = await createSession(db, { userId: owner.id, organizationId: organization.id });
    const tenantSession = await createSession(db, { userId: tenant.id, organizationId: organization.id });
    const { token: inviteToken } = await inviteMember((await buildActorContext(owner.id, organization.id))!, {
      email: "new@late.rw", roleId: (await db.role.findFirstOrThrow({ where: { organizationId: organization.id, key: "finance" } })).id,
    });

    await expect(suspendOrganization(admin, organization.id, "no")).rejects.toThrow(/reason/);
    const r = await suspendOrganization(admin, organization.id, "Subscription unpaid for 3 months");
    expect(r.sessionsEnded).toBe(2);

    expect(await validateSessionToken(db, staffSession.token)).toBeNull();
    expect(await validateSessionToken(db, tenantSession.token)).toBeNull();
    expect(await authenticate("late@ituze.rw", PASS)).toEqual({ ok: false, reason: "org_suspended", organizationName: "Late Payers Ltd", isTenant: false });
    expect(await authenticate("tenant@late.rw", PASS)).toEqual({ ok: false, reason: "org_suspended", organizationName: "Late Payers Ltd", isTenant: true });
    // A wrong password learns nothing about the suspension.
    expect(await authenticate("late@ituze.rw", "wrong-pass1")).toEqual({ ok: false, reason: "invalid" });
    expect(await buildActorContext(owner.id, organization.id)).toBeNull();
    expect(await getInvitation(inviteToken)).toBeNull();
    expect(await db.membership.count({ where: { organizationId: organization.id } })).toBe(2); // nothing deleted

    const detail = await getOrganizationForAdmin(admin, organization.id);
    expect(detail.status).toBe("SUSPENDED");
    expect(detail.suspendedReason).toBe("Subscription unpaid for 3 months");
    await expect(suspendOrganization(admin, organization.id, "Again for the record")).rejects.toThrow(DomainError);

    await reactivateOrganization(admin, organization.id, "Paid in full");
    expect(await authenticate("late@ituze.rw", PASS)).toMatchObject({ ok: true, organizationId: organization.id });
    expect(await authenticate("tenant@late.rw", PASS)).toMatchObject({ ok: true, isTenant: true });
    expect(await getInvitation(inviteToken)).not.toBeNull();
    const after = await getOrganizationForAdmin(admin, organization.id);
    expect(after.history.map((h) => [h.action, h.reason])).toEqual([
      ["platform.org.reactivate", "Paid in full"],
      ["platform.org.suspend", "Subscription unpaid for 3 months"],
    ]);
  });

  it("lets someone in two organizations keep working in the one that is still active", async () => {
    const admin = await makeAdmin();
    const a = await org("First Org", "both@ituze.rw");
    const b = await org("Second Org", "boss2@ituze.rw");
    const finance = await db.role.findFirstOrThrow({ where: { organizationId: b.organization.id, key: "finance" } });
    await db.membership.create({ data: { organizationId: b.organization.id, userId: a.user.id, roleId: finance.id } });
    await suspendOrganization(admin, a.organization.id, "Breach of agreement");
    expect(await authenticate("both@ituze.rw", PASS)).toMatchObject({ ok: true, organizationId: b.organization.id });
  });

  it("can't be done by an admin who belongs to that organization", async () => {
    const admin = await makeAdmin();
    const home = await db.membership.findFirstOrThrow({ where: { userId: admin.userId } });
    await expect(suspendOrganization(admin, home.organizationId, "Suspending my own org")).rejects.toThrow(/another platform admin/);
  });
});

describe("suspending a person", () => {
  it("signs them out everywhere and refuses sign-in until reactivated", async () => {
    const admin = await makeAdmin();
    const { user, organization } = await org("Good Org", "bad.actor@ituze.rw");
    const s = await createSession(db, { userId: user.id, organizationId: organization.id });
    await suspendUser(admin, user.id, "Shared login with outsiders");
    expect(await validateSessionToken(db, s.token)).toBeNull();
    expect(await authenticate("bad.actor@ituze.rw", PASS)).toEqual({ ok: false, reason: "suspended" });
    expect(await authenticate("bad.actor@ituze.rw", "wrong-pass1")).toEqual({ ok: false, reason: "invalid" });
    expect(await buildActorContext(user.id, organization.id)).toBeNull();
    expect((await getUserForAdmin(admin, user.id)).suspendedReason).toBe("Shared login with outsiders");

    await reactivateUser(admin, user.id);
    expect(await authenticate("bad.actor@ituze.rw", PASS)).toMatchObject({ ok: true });
  });

  it("won't suspend yourself or another platform admin", async () => {
    const admin = await makeAdmin();
    await expect(suspendUser(admin, admin.userId, "Testing self suspend")).rejects.toThrow(/your own/);
    const other = await grantPlatformAdmin("second@ituze.rw", "Second Admin");
    await expect(suspendUser(admin, other.userId, "Testing admin suspend")).rejects.toThrow(/Platform admins/);
  });
});

describe("the audit log", () => {
  it("records every console action with who did it and why", async () => {
    const admin = await makeAdmin();
    const { user, organization } = await org("Audit Org", "audit@ituze.rw");
    await suspendOrganization(admin, organization.id, "Late on fees");
    await reactivateOrganization(admin, organization.id);
    await suspendUser(admin, user.id, "Fraud report");
    const log = await listPlatformAudit(admin);
    expect(log.entries.map((e) => e.action)).toEqual(["platform.user.suspend", "platform.org.reactivate", "platform.org.suspend", "platform.admin.grant"]);
    expect(log.entries[0]).toMatchObject({ actorName: "Admin Home Owner", reason: "Fraud report", target: { type: "User", id: user.id, name: "Audit Org Owner" } });
    expect(log.entries[3].actorName).toBe("Command line");
    const onlySuspensions = await listPlatformAudit(admin, { actions: ["platform.org.suspend"] });
    expect(onlySuspensions.total).toBe(1);
    // Audit entries are immutable.
    await expect(db.auditLog.deleteMany({ where: { action: "platform.org.suspend" } })).rejects.toThrow();
  });
});

describe("platform figures", () => {
  it("come from real records and leave sample organizations out", async () => {
    const admin = await makeAdmin();
    const { organization } = await org("Real Org", "real@ituze.rw");
    const sample = await org("Demo Org", "demo@ituze.rw");
    await db.organization.update({ where: { id: sample.organization.id }, data: { isSample: true } });
    await suspendOrganization(admin, organization.id, "Testing the figures");
    const o = await platformOverview(admin);
    expect(o.organizations).toMatchObject({ total: 2, active: 1, suspended: 1, sample: 1 }); // Admin Home + Real Org
    expect(o.users.staff).toBe(2);
    expect(o.money.collectedThisMonth).toBe(0);
    expect(o.trend).toHaveLength(6);
    // Six consecutive Kigali months, even when "now" is the last evening of a 31-day month.
    const late = await platformOverview(admin, new Date("2026-12-31T20:00:00Z"));
    expect(late.trend.map((t) => t.label)).toEqual(["Jul", "Aug", "Sept", "Oct", "Nov", "Dec"].map((m) => (m === "Sept" ? expect.stringMatching(/^Sep/) : m)));

    const list = await listOrganizations(admin, { filter: "suspended" });
    expect(list.rows.map((r) => r.name)).toEqual(["Real Org"]);
    expect(list.tabs).toEqual({ all: 3, active: 1, suspended: 1, sample: 1 });
    expect((await listOrganizations(admin, { q: "real@" })).rows[0].owner?.email).toBe("real@ituze.rw");
    expect((await listUsers(admin, { filter: "admins" })).rows.map((u) => u.email)).toEqual(["root@ituze.rw"]);
  });
});

describe("bootstrapping a super admin from the command line", () => {
  it("creates a new admin with no usable password and a one-time link to choose one", async () => {
    const r = await grantPlatformAdmin("Boss@Ituze.rw", "Platform Boss");
    expect(r.created).toBe(true);
    expect(r.setupToken).toBeTruthy();
    expect(await authenticate("boss@ituze.rw", PASS)).toEqual({ ok: false, reason: "invalid" });
    await resetPassword(r.setupToken!, PASS);
    await expect(resetPassword(r.setupToken!, "Another2026")).rejects.toThrow(DomainError);
    expect(await authenticate("boss@ituze.rw", PASS)).toMatchObject({ ok: true, organizationId: null, isPlatformAdmin: true });
    expect((await listPlatformAdmins()).map((a) => a.email)).toEqual(["boss@ituze.rw"]);
  });

  it("promotes an existing account, and is idempotent", async () => {
    const { user } = await org("Owner Org", "owner@ituze.rw");
    expect(await grantPlatformAdmin("owner@ituze.rw")).toMatchObject({ created: false, already: false, setupToken: null, userId: user.id });
    expect(await grantPlatformAdmin("owner@ituze.rw")).toMatchObject({ already: true });
    expect(await authenticate("owner@ituze.rw", PASS)).toMatchObject({ ok: true, isPlatformAdmin: true });
  });
});
