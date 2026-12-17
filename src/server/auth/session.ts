import type { PrismaClient } from "@/generated/prisma/client";
import { generateToken, hashToken } from "./tokens";

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days, sliding
const RENEW_WHEN_LEFT_MS = SESSION_TTL_MS / 2;
const TOUCH_EVERY_MS = 5 * 60 * 1000;

export async function createSession(
  db: PrismaClient,
  input: { userId: string; organizationId: string | null; ipAddress?: string | null; userAgent?: string | null },
) {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.session.create({
    data: {
      id: hashToken(token),
      userId: input.userId,
      organizationId: input.organizationId,
      expiresAt,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent?.slice(0, 300) ?? null,
    },
  });
  return { token, expiresAt };
}

/**
 * Returns the live session for a cookie token, or null. Expired sessions and
 * sessions of deactivated or suspended users are deleted. Sliding expiry: a session used
 * in the second half of its life is extended.
 */
export async function validateSessionToken(db: PrismaClient, token: string) {
  const id = hashToken(token);
  // One round trip: the session, its user and the user's active memberships
  // (with role permissions), so a page can authorise without further queries.
  const session = await db.session.findUnique({
    where: { id },
    include: {
      user: {
        include: {
          memberships: {
            // A suspended organization's memberships don't count: its people can't act in it.
            where: { status: "ACTIVE", organization: { status: "ACTIVE" } },
            include: {
              role: { include: { permissions: { select: { permissionKey: true } } } },
              propertyAccess: { select: { propertyId: true } },
              organization: { select: { name: true } },
            },
          },
        },
      },
    },
  });
  if (!session) return null;
  const now = Date.now();
  if (session.expiresAt.getTime() <= now || !session.user.isActive || session.user.suspendedAt) {
    await db.session.delete({ where: { id } }).catch(() => {});
    return null;
  }
  let expiresAt = session.expiresAt;
  const needsRenew = expiresAt.getTime() - now < RENEW_WHEN_LEFT_MS;
  const needsTouch = now - session.lastSeenAt.getTime() > TOUCH_EVERY_MS;
  if (needsRenew) {
    expiresAt = new Date(now + SESSION_TTL_MS);
    await db.session.update({ where: { id }, data: { expiresAt, lastSeenAt: new Date(now) } });
  } else if (needsTouch) {
    // Bookkeeping only: don't make the page wait for it.
    void db.session.update({ where: { id }, data: { lastSeenAt: new Date(now) } }).catch(() => {});
  }
  return { ...session, expiresAt, renewed: needsRenew };
}

export async function invalidateSession(db: PrismaClient, token: string) {
  await db.session.deleteMany({ where: { id: hashToken(token) } });
}

export async function invalidateUserSessions(db: PrismaClient, userId: string, exceptToken?: string) {
  await db.session.deleteMany({
    where: { userId, ...(exceptToken ? { NOT: { id: hashToken(exceptToken) } } : {}) },
  });
}
