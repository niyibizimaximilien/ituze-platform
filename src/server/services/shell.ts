import { db } from "../db/client";
import type { ActorContext } from "../auth/context";

/** Unread counts for the app frame; two queries, run in parallel. */
export async function getUnreadCounts(ctx: ActorContext) {
  const [unreadNotifications, participations] = await Promise.all([
    db.notification.count({ where: { userId: ctx.userId, organizationId: ctx.organizationId, readAt: null } }),
    db.conversationParticipant.findMany({
      where: { userId: ctx.userId, conversation: { organizationId: ctx.organizationId } },
      select: { lastReadAt: true, conversation: { select: { lastMessageAt: true } } },
    }),
  ]);
  return {
    unreadNotifications,
    unreadMessages: participations.filter((p) => !p.lastReadAt || p.lastReadAt < p.conversation.lastMessageAt).length,
  };
}
