import { db } from "../db/client";
import type { ActorContext } from "../auth/context";

/** Data the app frame needs on every page: who's signed in and unread counts. */
export async function getShellData(ctx: ActorContext) {
  const [membership, unreadNotifications, participations] = await Promise.all([
    db.membership.findUniqueOrThrow({
      where: { id: ctx.membershipId },
      select: { title: true, role: { select: { name: true } }, user: { select: { fullName: true, avatarUrl: true } }, organization: { select: { name: true } } },
    }),
    db.notification.count({ where: { userId: ctx.userId, organizationId: ctx.organizationId, readAt: null } }),
    db.conversationParticipant.findMany({
      where: { userId: ctx.userId, conversation: { organizationId: ctx.organizationId } },
      select: { lastReadAt: true, conversation: { select: { lastMessageAt: true } } },
    }),
  ]);
  return {
    viewer: {
      fullName: membership.user.fullName,
      avatarUrl: membership.user.avatarUrl,
      title: membership.title ?? membership.role.name,
      orgName: membership.organization.name,
    },
    unreadNotifications,
    unreadMessages: participations.filter((p) => !p.lastReadAt || p.lastReadAt < p.conversation.lastMessageAt).length,
  };
}
