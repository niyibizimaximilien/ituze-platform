import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { db } from "../db/client";
import { createSession, invalidateSession, SESSION_TTL_MS, validateSessionToken } from "./session";
import { ForbiddenError, type ActorContext } from "./context";
import { isPermissionKey, type PermissionKey } from "./permissions";

export const SESSION_COOKIE = "ituze_session";

function cookieOptions(expires: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.SECURE_COOKIES === "true" || process.env.NODE_ENV === "production",
    path: "/",
    expires,
  };
}

async function requestMeta() {
  const h = await headers();
  return {
    ipAddress: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip"),
    userAgent: h.get("user-agent"),
  };
}

/** Call from a Server Action or Route Handler after a successful login. */
export async function startSession(userId: string, organizationId: string | null) {
  const meta = await requestMeta();
  const { token, expiresAt } = await createSession(db, { userId, organizationId, ...meta });
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(expiresAt));
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await invalidateSession(db, token);
  store.delete(SESSION_COOKIE);
}

export async function currentSessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

/** The signed-in session (deduplicated per request), or null. */
export const getSession = cache(async () => {
  const token = await currentSessionToken();
  if (!token) return null;
  return validateSessionToken(db, token);
});

/** The signed-in user's membership in their active organization (from the session query; no extra round trip). */
const getMembership = cache(async () => {
  const session = await getSession();
  if (!session?.organizationId) return null;
  return session.user.memberships.find((m) => m.organizationId === session.organizationId) ?? null;
});

/** Actor for the signed-in user's active organization, or null. */
export const getActor = cache(async (): Promise<ActorContext | null> => {
  const m = await getMembership();
  if (!m) return null;
  const meta = await requestMeta();
  return {
    userId: m.userId,
    organizationId: m.organizationId,
    membershipId: m.id,
    roleKey: m.role.key,
    permissions: new Set(m.role.permissions.map((p) => p.permissionKey).filter(isPermissionKey)),
    propertyIds: m.allProperties ? null : m.propertyAccess.map((a) => a.propertyId),
    ipAddress: meta.ipAddress ?? null,
    userAgent: meta.userAgent ?? null,
  };
});

/** Name, title and organization for the app frame. */
export const getViewer = cache(async () => {
  const session = await getSession();
  const m = await getMembership();
  if (!session || !m) return null;
  return {
    fullName: session.user.fullName,
    avatarUrl: session.user.avatarUrl,
    title: m.title ?? m.role.name,
    orgName: m.organization.name,
  };
});

/** For pages: send signed-out users to /login. */
export async function requireActor(...anyOf: PermissionKey[]): Promise<ActorContext> {
  const actor = await getActor();
  if (!actor) {
    const session = await getSession();
    redirect(!session ? "/login" : session.user.isPlatformAdmin ? "/admin" : "/no-access");
  }
  if (isTenantActor(actor)) redirect("/portal"); // tenants use the portal, never the staff app
  if (anyOf.length && !anyOf.some((p) => actor.permissions.has(p))) redirect("/no-access");
  return actor;
}

/** Tenant portal accounts hold the "tenant" role. */
export function isTenantActor(actor: Pick<ActorContext, "roleKey">) {
  return actor.roleKey === "tenant";
}

/** A tenant portal user, with the tenant record they are. */
export type TenantActor = ActorContext & { tenantId: string };

const tenantRecord = cache(async (userId: string, organizationId: string) =>
  db.tenant.findFirst({ where: { userId, organizationId }, select: { id: true } }),
);

async function tenantActor(): Promise<TenantActor | null> {
  const actor = await getActor();
  if (!actor || !isTenantActor(actor)) return null;
  const t = await tenantRecord(actor.userId, actor.organizationId);
  return t ? { ...actor, tenantId: t.id } : null;
}

/** For portal pages: staff go to their dashboard, signed-out visitors to sign in. */
export async function requireTenant(): Promise<TenantActor> {
  const t = await tenantActor();
  if (t) return t;
  const actor = await getActor();
  if (actor && !isTenantActor(actor)) redirect("/dashboard");
  const session = await getSession();
  redirect(session ? "/no-access" : "/login?next=/portal");
}

/** For route handlers: the tenant actor, or null. */
export async function requireTenantOrNull(): Promise<TenantActor | null> {
  return tenantActor();
}

/** For portal server actions. */
export async function tenantOrThrow(): Promise<TenantActor> {
  const t = await tenantActor();
  if (!t) throw new ForbiddenError("Your session has ended. Sign in again.");
  return t;
}

/** For server actions: throws instead of redirecting. */
export async function actorOrThrow(): Promise<ActorContext> {
  const actor = await getActor();
  if (!actor) throw new ForbiddenError("Your session has ended. Sign in again.");
  if (isTenantActor(actor)) throw new ForbiddenError();
  return actor;
}

// ───────────── Platform (super admin) ─────────────

/** A platform super admin: above every organization, acting from the /admin console. */
export type PlatformAdmin = {
  userId: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  ipAddress: string | null;
  userAgent: string | null;
};

export const getPlatformAdmin = cache(async (): Promise<PlatformAdmin | null> => {
  const session = await getSession();
  if (!session?.user.isPlatformAdmin) return null;
  const meta = await requestMeta();
  return {
    userId: session.user.id,
    fullName: session.user.fullName,
    email: session.user.email,
    avatarUrl: session.user.avatarUrl,
    ipAddress: meta.ipAddress ?? null,
    userAgent: meta.userAgent ?? null,
  };
});

/** For console pages. Anyone else gets the ordinary not-found page, so the console isn't advertised. */
export async function requirePlatformAdmin(): Promise<PlatformAdmin> {
  const admin = await getPlatformAdmin();
  if (admin) return admin;
  if (!(await getSession())) redirect("/login?next=/admin");
  notFound();
}

/** For console server actions. */
export async function platformAdminOrThrow(): Promise<PlatformAdmin> {
  const admin = await getPlatformAdmin();
  if (!admin) throw new ForbiddenError("Only platform admins can do that.");
  return admin;
}

export { SESSION_TTL_MS };
