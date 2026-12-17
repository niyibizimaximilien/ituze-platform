import { beforeEach, describe, expect, it } from "vitest";
import { db, resetDb } from "../helpers";
import { DomainError } from "@/server/auth/context";
import { createSession, validateSessionToken } from "@/server/auth/session";
import {
  acceptInvitation, authenticate, buildActorContext, changePassword, inviteMember, registerOwner, requestPasswordReset, resetPassword,
} from "@/server/services/auth";

const owner = { fullName: "Fiston Giraneza", email: "Fiston@Ituze.rw", password: "Kigali2026", organizationName: "Ituze Real Estate Ltd" };

beforeEach(resetDb);

describe("registration", () => {
  it("creates the owner, the organization and its system roles", async () => {
    const { user, organization } = await registerOwner(owner);
    expect(user.email).toBe("fiston@ituze.rw");
    expect(user.passwordHash).not.toContain("Kigali2026");
    const roles = await db.role.findMany({ where: { organizationId: organization.id } });
    expect(roles.map((r) => r.key).sort()).toEqual(["finance", "maintenance", "owner", "property_manager", "tenant"]);
    expect(await db.propertyType.count({ where: { organizationId: organization.id } })).toBeGreaterThan(5);
    expect(await db.expenseCategory.count({ where: { organizationId: organization.id } })).toBeGreaterThan(5);
    const ctx = await buildActorContext(user.id, organization.id);
    expect(ctx?.roleKey).toBe("owner");
    expect(ctx?.permissions.has("roles.manage")).toBe(true);
  });

  it("refuses a duplicate email and weak passwords", async () => {
    await registerOwner(owner);
    await expect(registerOwner({ ...owner, email: "fiston@ituze.rw" })).rejects.toThrow(DomainError);
    await expect(registerOwner({ ...owner, email: "other@x.rw", password: "short" })).rejects.toThrow(/8 characters/);
  });
});

describe("login", () => {
  it("accepts the right password and rejects a wrong one", async () => {
    const { user, organization } = await registerOwner(owner);
    expect(await authenticate("FISTON@ituze.rw", "Kigali2026")).toEqual({ ok: true, userId: user.id, organizationId: organization.id, isTenant: false, isPlatformAdmin: false });
    expect(await authenticate("fiston@ituze.rw", "wrong-pass1")).toEqual({ ok: false, reason: "invalid" });
    expect(await authenticate("nobody@ituze.rw", "Kigali2026")).toEqual({ ok: false, reason: "invalid" });
  });

  it("locks the account after 5 failed attempts", async () => {
    await registerOwner(owner);
    for (let i = 0; i < 4; i++) expect((await authenticate(owner.email, "nope12345")).ok).toBe(false);
    expect(await authenticate(owner.email, "nope12345")).toEqual({ ok: false, reason: "locked" });
    expect(await authenticate(owner.email, owner.password)).toEqual({ ok: false, reason: "locked" });
  });

  it("blocks deactivated users", async () => {
    const { user } = await registerOwner(owner);
    await db.user.update({ where: { id: user.id }, data: { isActive: false } });
    expect(await authenticate(owner.email, owner.password)).toEqual({ ok: false, reason: "inactive" });
  });
});

describe("sessions", () => {
  it("validates live sessions and drops expired ones", async () => {
    const { user, organization } = await registerOwner(owner);
    const { token } = await createSession(db, { userId: user.id, organizationId: organization.id });
    expect((await validateSessionToken(db, token))?.userId).toBe(user.id);
    expect(await db.session.findFirst({ where: { id: token } })).toBeNull(); // only the hash is stored
    await db.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await validateSessionToken(db, token)).toBeNull();
    expect(await db.session.count()).toBe(0);
  });
});

describe("password reset", () => {
  it("works once, then the link is spent and old sessions end", async () => {
    const { user, organization } = await registerOwner(owner);
    const { token: sessionToken } = await createSession(db, { userId: user.id, organizationId: organization.id });
    const issued = await requestPasswordReset(owner.email);
    expect(issued).not.toBeNull();
    await resetPassword(issued!.token, "NewPass2026");
    expect((await authenticate(owner.email, "NewPass2026")).ok).toBe(true);
    await expect(resetPassword(issued!.token, "Another2026")).rejects.toThrow(DomainError);
    expect(await validateSessionToken(db, sessionToken)).toBeNull();
  });

  it("says nothing about unknown emails", async () => {
    expect(await requestPasswordReset("ghost@ituze.rw")).toBeNull();
  });

  it("changes password only with the current one", async () => {
    const { user } = await registerOwner(owner);
    await expect(changePassword(user.id, "bad", "NewPass2026")).rejects.toThrow(/current password/);
    await changePassword(user.id, owner.password, "NewPass2026");
    expect((await authenticate(owner.email, "NewPass2026")).ok).toBe(true);
  });
});

describe("invitations and roles", () => {
  it("lets an admin invite a finance officer who then has only finance rights", async () => {
    const { user, organization } = await registerOwner(owner);
    const ctx = (await buildActorContext(user.id, organization.id))!;
    const finance = await db.role.findFirstOrThrow({ where: { organizationId: organization.id, key: "finance" } });
    const { token } = await inviteMember(ctx, { email: "eric@ituze.rw", fullName: "Eric Niyonsaba", roleId: finance.id });
    const joined = await acceptInvitation(token, { fullName: "Eric Niyonsaba", password: "Finance2026" });
    const eric = (await buildActorContext(joined.userId, organization.id))!;
    expect(eric.permissions.has("payments.verify")).toBe(true);
    expect(eric.permissions.has("team.manage")).toBe(false);
    await expect(acceptInvitation(token, { fullName: "Again", password: "Finance2026" })).rejects.toThrow(DomainError);
  });

  it("refuses invites from members without team.manage", async () => {
    const { user, organization } = await registerOwner(owner);
    const ctx = (await buildActorContext(user.id, organization.id))!;
    const role = await db.role.findFirstOrThrow({ where: { organizationId: organization.id, key: "maintenance" } });
    await expect(inviteMember({ ...ctx, permissions: new Set() }, { email: "x@y.rw", roleId: role.id })).rejects.toThrow(DomainError);
  });

  it("scopes staff to assigned properties", async () => {
    const { user, organization } = await registerOwner(owner);
    const ctx = (await buildActorContext(user.id, organization.id))!;
    const prop = await db.property.create({ data: { organizationId: organization.id, code: "PRP-0001", name: "Green View Apartments" } });
    await db.property.create({ data: { organizationId: organization.id, code: "PRP-0002", name: "Palm Residency" } });
    const pm = await db.role.findFirstOrThrow({ where: { organizationId: organization.id, key: "property_manager" } });
    const { token } = await inviteMember(ctx, { email: "claudine@ituze.rw", roleId: pm.id, propertyIds: [prop.id] });
    const joined = await acceptInvitation(token, { fullName: "Claudine Uwase", password: "Manager2026" });
    const claudine = (await buildActorContext(joined.userId, organization.id))!;
    expect(claudine.propertyIds).toEqual([prop.id]);
  });
});

describe("organization isolation", () => {
  it("gives a user no context in an organization they don't belong to", async () => {
    const a = await registerOwner(owner);
    const b = await registerOwner({ ...owner, email: "other@landlord.rw", organizationName: "Other Landlord" });
    expect(await buildActorContext(a.user.id, b.organization.id)).toBeNull();
  });

  it("removes access when a membership is deactivated", async () => {
    const { user, organization, membership } = await registerOwner(owner);
    await db.membership.update({ where: { id: membership.id }, data: { status: "DEACTIVATED" } });
    expect(await buildActorContext(user.id, organization.id)).toBeNull();
  });
});
