import "server-only";
import { db } from "../db/client";
import { assertCan, DomainError, ForbiddenError, NotFoundError, type ActorContext } from "../auth/context";
import { audit } from "../audit";
import { ALL_PERMISSIONS, PERMISSIONS, SYSTEM_ROLES, isPermissionKey, type PermissionKey, type SystemRoleKey } from "../auth/permissions";
import { appUrl, sendMail } from "../mail";
import { inviteMember } from "./auth";

/** Roles staff can hold (the tenant role is for the tenant portal). */
const STAFF_ROLE = { key: { not: "tenant" } };

export const MODULE_LABELS: Record<string, string> = {
  dashboard: "Dashboard", reports: "Reports", properties: "Properties", units: "Units", tenants: "Tenants", leases: "Leases",
  payments: "Payments", arrears: "Arrears", maintenance: "Maintenance", expenses: "Expenses", messages: "Messages", team: "Team", settings: "Settings", portal: "Tenant portal",
};

export async function listTeam(ctx: ActorContext) {
  assertCan(ctx, "team.view");
  const [members, invitations, roles] = await Promise.all([
    db.membership.findMany({
      where: { organizationId: ctx.organizationId, role: STAFF_ROLE },
      orderBy: [{ status: "asc" }, { user: { fullName: "asc" } }],
      select: {
        id: true, status: true, title: true, allProperties: true, createdAt: true, userId: true,
        user: { select: { fullName: true, email: true, phone: true, avatarUrl: true, lastLoginAt: true } },
        role: { select: { id: true, key: true, name: true } },
        _count: { select: { propertyAccess: true } },
      },
    }),
    db.invitation.findMany({
      where: { organizationId: ctx.organizationId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, fullName: true, expiresAt: true, createdAt: true, propertyIds: true, role: { select: { name: true } } },
    }),
    listRoles(ctx, true),
  ]);
  return { members, invitations, roles };
}

export async function getMember(ctx: ActorContext, id: string) {
  assertCan(ctx, "team.view");
  const m = await db.membership.findFirst({
    where: { id, organizationId: ctx.organizationId, role: STAFF_ROLE },
    include: {
      user: { select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true, lastLoginAt: true, createdAt: true } },
      role: { include: { permissions: { select: { permissionKey: true } } } },
      propertyAccess: { select: { property: { select: { id: true, name: true } } } },
    },
  });
  if (!m) throw new NotFoundError("Team member not found.");
  const [activity, jobs, invitedBy] = await Promise.all([
    db.auditLog.findMany({ where: { organizationId: ctx.organizationId, actorId: m.userId }, orderBy: { createdAt: "desc" }, take: 15, select: { id: true, action: true, entityType: true, createdAt: true } }),
    db.maintenanceAssignment.findMany({
      where: { membershipId: m.id, endedAt: null, request: { status: { in: ["ASSIGNED", "IN_PROGRESS"] } } },
      select: { request: { select: { id: true, code: true, title: true, status: true, property: { select: { name: true } } } } },
    }),
    m.invitedById ? db.user.findUnique({ where: { id: m.invitedById }, select: { fullName: true } }) : null,
  ]);
  return { member: m, activity, jobs: jobs.map((j) => j.request), invitedBy: invitedBy?.fullName ?? null, isSelf: m.userId === ctx.userId };
}

async function ownerCount(organizationId: string) {
  return db.membership.count({ where: { organizationId, status: "ACTIVE", role: { key: "owner" } } });
}

export async function updateMember(ctx: ActorContext, id: string, input: { roleId: string; title?: string | null; allProperties: boolean; propertyIds: string[] }) {
  assertCan(ctx, "team.manage");
  const { member: m, isSelf } = await getMember(ctx, id);
  const role = await db.role.findFirst({ where: { id: input.roleId, organizationId: ctx.organizationId, ...STAFF_ROLE } });
  if (!role) throw new DomainError("Choose a role.", "roleId");
  if (isSelf && role.id !== m.roleId) throw new DomainError("You can't change your own role. Ask another admin.", "roleId");
  if ((role.key === "owner" || m.role.key === "owner") && role.id !== m.roleId && ctx.roleKey !== "owner") throw new ForbiddenError("Only an admin can give or take away the Admin role.");
  if (m.role.key === "owner" && role.key !== "owner" && (await ownerCount(ctx.organizationId)) <= 1) throw new DomainError("Keep at least one Admin.", "roleId");
  const propertyIds = input.allProperties ? [] : (await db.property.findMany({ where: { organizationId: ctx.organizationId, id: { in: input.propertyIds } }, select: { id: true } })).map((p) => p.id);
  if (!input.allProperties && !propertyIds.length) throw new DomainError("Pick at least one property, or give access to all.", "propertyIds");
  return db.$transaction(async (tx) => {
    await tx.propertyAccess.deleteMany({ where: { membershipId: id } });
    if (propertyIds.length) await tx.propertyAccess.createMany({ data: propertyIds.map((propertyId) => ({ membershipId: id, propertyId })) });
    const after = await tx.membership.update({ where: { id }, data: { roleId: role.id, title: input.title?.trim() || role.name, allProperties: input.allProperties } });
    await audit(tx, ctx, { action: "member.update", entityType: "Membership", entityId: id, before: { role: m.role.key, allProperties: m.allProperties }, after: { role: role.key, allProperties: input.allProperties, propertyIds } });
    return after;
  });
}

export async function setMemberStatus(ctx: ActorContext, id: string, status: "ACTIVE" | "DEACTIVATED") {
  assertCan(ctx, "team.manage");
  const { member: m, isSelf } = await getMember(ctx, id);
  if (isSelf) throw new DomainError("You can't deactivate yourself.");
  if (m.role.key === "owner" && ctx.roleKey !== "owner") throw new ForbiddenError("Only an admin can deactivate another admin.");
  if (status === "DEACTIVATED" && m.role.key === "owner" && (await ownerCount(ctx.organizationId)) <= 1) throw new DomainError("Keep at least one Admin.");
  return db.$transaction(async (tx) => {
    const after = await tx.membership.update({ where: { id }, data: { status, deactivatedAt: status === "DEACTIVATED" ? new Date() : null } });
    // Sign them out of this organization at once.
    if (status === "DEACTIVATED") await tx.session.deleteMany({ where: { userId: m.userId, organizationId: ctx.organizationId } });
    await audit(tx, ctx, { action: status === "DEACTIVATED" ? "member.deactivate" : "member.reactivate", entityType: "Membership", entityId: id });
    return after;
  });
}

/** Invite by email; returns the link too, so it can be shared on WhatsApp when email isn't set up. */
export async function invite(ctx: ActorContext, input: { email: string; fullName?: string; roleId: string; propertyIds?: string[] }) {
  assertCan(ctx, "team.manage");
  const role = await db.role.findFirst({ where: { id: input.roleId, organizationId: ctx.organizationId, ...STAFF_ROLE } });
  if (!role) throw new DomainError("Choose a role.", "roleId");
  const { invitation, token } = await inviteMember(ctx, input);
  const link = appUrl(`/invite/${token}`);
  const org = await db.organization.findUniqueOrThrow({ where: { id: ctx.organizationId }, select: { name: true } });
  const { delivered } = await sendMail({
    to: invitation.email,
    subject: `You're invited to ${org.name} on Ituze`,
    text: `Muraho${invitation.fullName ? ` ${invitation.fullName.split(/\s+/)[0]}` : ""},\n\nYou've been invited to join ${org.name} on Ituze Real Estate as ${role.name}.\n\nAccept here (valid for 7 days):\n${link}\n`,
  }).catch(() => ({ delivered: false }));
  return { invitation, link, delivered, orgName: org.name, roleName: role.name };
}

export async function revokeInvitation(ctx: ActorContext, id: string) {
  assertCan(ctx, "team.manage");
  const r = await db.invitation.updateMany({ where: { id, organizationId: ctx.organizationId, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  if (!r.count) throw new NotFoundError("Invitation not found.");
  await audit(db, ctx, { action: "member.invite_revoke", entityType: "Invitation", entityId: id });
}

// ───────────── Roles ─────────────

export async function listRoles(ctx: ActorContext, skipCheck = false) {
  if (!skipCheck) assertCan(ctx, "team.view");
  const roles = await db.role.findMany({
    where: { organizationId: ctx.organizationId, ...STAFF_ROLE },
    orderBy: [{ isSystem: "desc" }, { name: "asc" }],
    select: { id: true, key: true, name: true, description: true, isSystem: true, _count: { select: { memberships: { where: { status: "ACTIVE" } }, permissions: true } } },
  });
  return roles;
}

export async function getRole(ctx: ActorContext, id: string) {
  assertCan(ctx, "team.view");
  const r = await db.role.findFirst({ where: { id, organizationId: ctx.organizationId, ...STAFF_ROLE }, include: { permissions: { select: { permissionKey: true } }, _count: { select: { memberships: true, invitations: { where: { acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } } } } } } });
  if (!r) throw new NotFoundError("Role not found.");
  return { role: r, granted: new Set(r.permissions.map((p) => p.permissionKey)), locked: r.key === "owner" };
}

/** Permissions grouped by module, in catalogue order. */
export function permissionMatrix() {
  const groups = new Map<string, { key: PermissionKey; description: string }[]>();
  for (const key of ALL_PERMISSIONS) {
    if (key === "portal.self") continue;
    const m = PERMISSIONS[key].module;
    if (!groups.has(m)) groups.set(m, []);
    groups.get(m)!.push({ key, description: PERMISSIONS[key].description });
  }
  return [...groups.entries()].map(([module, perms]) => ({ module, label: MODULE_LABELS[module] ?? module, perms }));
}

function clean(perms: string[]) {
  return [...new Set(perms)].filter(isPermissionKey).filter((p) => p !== "portal.self");
}

export async function saveRole(ctx: ActorContext, id: string | null, input: { name: string; description?: string | null; permissions: string[] }) {
  assertCan(ctx, "roles.manage");
  const name = input.name.trim();
  if (!name) throw new DomainError("Name the role.", "name");
  const perms = clean(input.permissions);
  if (!perms.length) throw new DomainError("Tick at least one permission.", "permissions");
  if (id) {
    const { role, locked } = await getRole(ctx, id);
    if (locked) throw new DomainError("The Admin role always has every permission.");
    if (ctx.membershipId && role.id === (await db.membership.findUnique({ where: { id: ctx.membershipId }, select: { roleId: true } }))?.roleId && !perms.includes("roles.manage")) {
      throw new DomainError("You'd lose the right to edit roles. Keep “Edit roles and permissions” on your own role.", "permissions");
    }
    const clash = await db.role.findFirst({ where: { organizationId: ctx.organizationId, name: { equals: name, mode: "insensitive" }, id: { not: id } } });
    if (clash) throw new DomainError("Another role already has this name.", "name");
    return db.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      await tx.rolePermission.createMany({ data: perms.map((permissionKey) => ({ roleId: id, permissionKey })) });
      const after = await tx.role.update({ where: { id }, data: { name, description: input.description?.trim() || null } });
      await audit(tx, ctx, { action: "role.update", entityType: "Role", entityId: id, before: { name: role.name, permissions: [...role.permissions.map((p) => p.permissionKey)] }, after: { name, permissions: perms } });
      return after;
    });
  }
  const clash = await db.role.findFirst({ where: { organizationId: ctx.organizationId, name: { equals: name, mode: "insensitive" } } });
  if (clash) throw new DomainError("A role with this name already exists.", "name");
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "role";
  let key = `custom_${base}`;
  for (let i = 2; await db.role.findFirst({ where: { organizationId: ctx.organizationId, key } }); i++) key = `custom_${base}_${i}`;
  return db.$transaction(async (tx) => {
    const r = await tx.role.create({ data: { organizationId: ctx.organizationId, key, name, description: input.description?.trim() || null, isSystem: false, permissions: { create: perms.map((permissionKey) => ({ permissionKey })) } } });
    await audit(tx, ctx, { action: "role.create", entityType: "Role", entityId: r.id, after: { name, permissions: perms } });
    return r;
  });
}

export async function deleteRole(ctx: ActorContext, id: string) {
  assertCan(ctx, "roles.manage");
  const { role } = await getRole(ctx, id);
  if (role.isSystem) throw new DomainError("Built-in roles can't be deleted.");
  if (role._count.memberships || role._count.invitations) throw new DomainError("Move everyone off this role (and cancel its pending invitations) first.");
  await db.$transaction(async (tx) => {
    await tx.invitation.deleteMany({ where: { roleId: id } }); // only used, cancelled or expired ones are left
    await tx.role.delete({ where: { id } });
    await audit(tx, ctx, { action: "role.delete", entityType: "Role", entityId: id, before: { name: role.name } });
  });
}

/** Put a built-in role back to Ituze's default permissions. */
export async function resetRole(ctx: ActorContext, id: string) {
  const { role } = await getRole(ctx, id);
  const def = SYSTEM_ROLES[role.key as SystemRoleKey];
  if (!role.isSystem || !def) throw new DomainError("Only built-in roles have defaults.");
  return saveRole(ctx, id, { name: role.name, description: role.description, permissions: def.permissions });
}
