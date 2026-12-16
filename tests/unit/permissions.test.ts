import { describe, expect, it } from "vitest";
import { ALL_PERMISSIONS, SYSTEM_ROLES } from "@/server/auth/permissions";
import { assertCan, canSeeProperty, ForbiddenError, propertyScope, type ActorContext } from "@/server/auth/context";

const actor = (perms: string[], propertyIds: string[] | null = null): ActorContext => ({
  userId: "u", organizationId: "o", membershipId: "m", roleKey: "x",
  permissions: new Set(perms) as ActorContext["permissions"], propertyIds,
});

describe("system roles", () => {
  it("only grant permissions that exist", () => {
    for (const role of Object.values(SYSTEM_ROLES)) for (const p of role.permissions) expect(ALL_PERMISSIONS).toContain(p);
  });
  it("keep tenants out of staff modules", () => {
    expect(SYSTEM_ROLES.tenant.permissions).not.toContain("payments.view");
    expect(SYSTEM_ROLES.tenant.permissions).not.toContain("tenants.view");
  });
  it("keep maintenance staff out of finances", () => {
    expect(SYSTEM_ROLES.maintenance.permissions.some((p) => p.startsWith("payments."))).toBe(false);
  });
  it("give the owner everything except the tenant portal", () => {
    expect(SYSTEM_ROLES.owner.permissions.length).toBe(ALL_PERMISSIONS.length - 1);
  });
});

describe("authorisation helpers", () => {
  it("assertCan throws without any of the permissions", () => {
    expect(() => assertCan(actor(["tenants.view"]), "payments.record")).toThrow(ForbiddenError);
    expect(() => assertCan(actor(["tenants.view"]), "payments.record", "tenants.view")).not.toThrow();
  });
  it("limits property scope for assigned staff", () => {
    expect(propertyScope(actor([], null))).toEqual({});
    expect(propertyScope(actor([], ["p1"]))).toEqual({ propertyId: { in: ["p1"] } });
    expect(canSeeProperty(actor([], ["p1"]), "p2")).toBe(false);
  });
});
