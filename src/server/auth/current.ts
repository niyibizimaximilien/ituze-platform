import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "../db/client";
import { buildActorContext } from "../services/auth";
import { createSession, invalidateSession, SESSION_TTL_MS, validateSessionToken } from "./session";
import { ForbiddenError, type ActorContext } from "./context";
import type { PermissionKey } from "./permissions";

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

/** Actor for the signed-in user's active organization, or null. */
export const getActor = cache(async (): Promise<ActorContext | null> => {
  const session = await getSession();
  if (!session?.organizationId) return null;
  return buildActorContext(session.userId, session.organizationId, await requestMeta());
});

/** For pages: send signed-out users to /login. */
export async function requireActor(...anyOf: PermissionKey[]): Promise<ActorContext> {
  const actor = await getActor();
  if (!actor) {
    const session = await getSession();
    redirect(session ? "/no-access" : "/login");
  }
  if (anyOf.length && !anyOf.some((p) => actor.permissions.has(p))) redirect("/no-access");
  return actor;
}

/** For server actions: throws instead of redirecting. */
export async function actorOrThrow(): Promise<ActorContext> {
  const actor = await getActor();
  if (!actor) throw new ForbiddenError("Your session has ended. Sign in again.");
  return actor;
}

export { SESSION_TTL_MS };
