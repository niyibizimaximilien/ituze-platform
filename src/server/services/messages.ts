import "server-only";
import { db } from "../db/client";
import { assertCan, DomainError, NotFoundError, type ActorContext } from "../auth/context";
import { audit } from "../audit";
import { tenantScope } from "./tenants";
import { notifyTenant } from "./notifications";

/**
 * Messages. Two kinds of conversation:
 * - with a tenant (tenantId set): the tenant reads and answers it in their
 *   portal account; a tenant without one gets each message through the
 *   manager's WhatsApp or SMS with one tap.
 * - with team members (no tenant): only the people in it see it.
 */

const MAX = 4000;

function newMessage(body: string) {
  return { type: "message_new" as const, title: "New message from your property manager", body: body.length > 120 ? `${body.slice(0, 117)}...` : body, link: "/portal/messages" };
}

/** Conversations this person may open. */
function visible(ctx: ActorContext) {
  return {
    organizationId: ctx.organizationId,
    OR: [
      { participants: { some: { userId: ctx.userId } } },
      { tenantId: { not: null }, ...(ctx.propertyIds ? { OR: [{ propertyId: null }, { propertyId: { in: [...ctx.propertyIds] } }] } : {}) },
    ],
  };
}

export async function listConversations(ctx: ActorContext, opts: { q?: string; filter?: "tenants" | "team" | "unread" } = {}) {
  assertCan(ctx, "messages.use");
  const q = opts.q?.trim();
  const rows = await db.conversation.findMany({
    where: {
      AND: [
        visible(ctx),
        opts.filter === "tenants" ? { tenantId: { not: null } } : opts.filter === "team" ? { tenantId: null } : {},
        q ? { OR: [{ subject: { contains: q, mode: "insensitive" as const } }, { tenant: { fullName: { contains: q, mode: "insensitive" as const } } }, { messages: { some: { body: { contains: q, mode: "insensitive" as const } } } }] } : {},
      ],
    },
    orderBy: { lastMessageAt: "desc" },
    take: 100,
    select: {
      id: true, subject: true, lastMessageAt: true,
      tenant: { select: { id: true, fullName: true, photoUrl: true, phone: true } },
      property: { select: { name: true } },
      participants: { select: { userId: true, lastReadAt: true, user: { select: { fullName: true, avatarUrl: true } } } },
      messages: { orderBy: { createdAt: "desc" }, take: 1, select: { body: true, createdAt: true, senderId: true, sender: { select: { fullName: true } } } },
    },
  });
  const items = rows.map((c) => {
    const me = c.participants.find((p) => p.userId === ctx.userId);
    const last = c.messages[0] ?? null;
    const others = c.participants.filter((p) => p.userId !== ctx.userId);
    const unread = !!last && last.senderId !== ctx.userId && (!me?.lastReadAt || me.lastReadAt < c.lastMessageAt);
    return {
      id: c.id, kind: c.tenant ? ("tenant" as const) : ("team" as const),
      title: c.tenant?.fullName ?? (others.map((o) => o.user.fullName).join(", ") || "Just you"),
      subject: c.subject, photo: c.tenant?.photoUrl ?? others[0]?.user.avatarUrl ?? null, place: c.property?.name ?? null,
      last: last ? { body: last.body, at: last.createdAt, mine: last.senderId === ctx.userId, by: last.sender.fullName } : null,
      unread,
    };
  });
  return opts.filter === "unread" ? items.filter((i) => i.unread) : items;
}

export async function getConversation(ctx: ActorContext, id: string) {
  assertCan(ctx, "messages.use");
  const c = await db.conversation.findFirst({
    where: { AND: [visible(ctx), { id }] },
    include: {
      tenant: { select: { id: true, fullName: true, phone: true, photoUrl: true, code: true, user: { select: { memberships: { where: { organizationId: ctx.organizationId, status: "ACTIVE" }, select: { id: true } } } } } },
      property: { select: { id: true, name: true } },
      participants: { include: { user: { select: { id: true, fullName: true, avatarUrl: true } } } },
    },
  });
  if (!c) throw new NotFoundError("Conversation not found.");
  const messages = await db.message.findMany({ where: { conversationId: id }, orderBy: { createdAt: "desc" }, take: 200, include: { sender: { select: { id: true, fullName: true, avatarUrl: true } } } });
  // Opening the thread marks it read for this person.
  await db.conversationParticipant.upsert({ where: { conversationId_userId: { conversationId: id, userId: ctx.userId } }, create: { conversationId: id, userId: ctx.userId, lastReadAt: new Date() }, update: { lastReadAt: new Date() } });
  // A tenant with an active portal account reads the thread in the app; others get it by WhatsApp or SMS.
  return { conversation: c, messages: messages.reverse(), tenantInApp: !!c.tenant?.user?.memberships.length };
}

export async function messageOptions(ctx: ActorContext) {
  assertCan(ctx, "messages.use");
  const [tenants, staff] = await Promise.all([
    db.tenant.findMany({ where: { organizationId: ctx.organizationId, ...tenantScope(ctx) }, orderBy: { fullName: "asc" }, select: { id: true, fullName: true, phone: true, code: true } }),
    db.membership.findMany({
      where: { organizationId: ctx.organizationId, status: "ACTIVE", userId: { not: ctx.userId }, role: { key: { not: "tenant" }, permissions: { some: { permissionKey: "messages.use" } } }, user: { isActive: true } },
      orderBy: { user: { fullName: "asc" } },
      select: { userId: true, title: true, role: { select: { name: true } }, user: { select: { fullName: true } } },
    }),
  ]);
  return { tenants, staff: staff.map((s) => ({ userId: s.userId, name: s.user.fullName, title: s.title ?? s.role.name })) };
}

/** Open (or reuse) a conversation and post its first message. */
export async function startConversation(ctx: ActorContext, input: { tenantId?: string | null; memberIds?: string[]; subject?: string | null; body: string }) {
  assertCan(ctx, "messages.use");
  const body = input.body.trim();
  if (!body) throw new DomainError("Write a message.", "body");
  if (body.length > MAX) throw new DomainError(`Keep a message under ${MAX} characters.`, "body");
  const opts = await messageOptions(ctx);
  let tenantId: string | null = null;
  let propertyId: string | null = null;
  let members: string[] = [];
  if (input.tenantId) {
    if (!opts.tenants.some((t) => t.id === input.tenantId)) throw new DomainError("Choose a tenant from the list.", "tenantId");
    tenantId = input.tenantId;
    const lease = await db.lease.findFirst({ where: { tenantId, status: { in: ["ACTIVE", "PENDING_APPROVAL"] } }, orderBy: { startDate: "desc" }, select: { propertyId: true } });
    propertyId = lease?.propertyId ?? null;
    const existing = await db.conversation.findFirst({ where: { organizationId: ctx.organizationId, tenantId }, select: { id: true } });
    if (existing) { await sendMessage(ctx, existing.id, body); return { id: existing.id }; }
  } else {
    members = [...new Set(input.memberIds ?? [])];
    if (!members.length) throw new DomainError("Choose a tenant or at least one team member.", "memberIds");
    if (!members.every((m) => opts.staff.some((s) => s.userId === m))) throw new DomainError("Choose team members from the list.", "memberIds");
  }
  return db.$transaction(async (tx) => {
    const c = await tx.conversation.create({
      data: {
        organizationId: ctx.organizationId, tenantId, propertyId, subject: input.subject?.trim() || null, lastMessageAt: new Date(),
        participants: { create: [{ userId: ctx.userId, lastReadAt: new Date() }, ...members.map((userId) => ({ userId }))] },
        messages: { create: { senderId: ctx.userId, body } },
      },
    });
    await audit(tx, ctx, { action: "conversation.start", entityType: "Conversation", entityId: c.id, after: { tenantId, members } });
    await notifyTenant(tx, ctx.organizationId, tenantId, newMessage(body), ctx.userId);
    return { id: c.id };
  });
}

export async function sendMessage(ctx: ActorContext, conversationId: string, bodyIn: string) {
  assertCan(ctx, "messages.use");
  const body = bodyIn.trim();
  if (!body) throw new DomainError("Write a message.", "body");
  if (body.length > MAX) throw new DomainError(`Keep a message under ${MAX} characters.`, "body");
  const c = await db.conversation.findFirst({ where: { AND: [visible(ctx), { id: conversationId }] }, select: { id: true, tenantId: true } });
  if (!c) throw new NotFoundError("Conversation not found.");
  const now = new Date();
  return db.$transaction(async (tx) => {
    const m = await tx.message.create({ data: { conversationId, senderId: ctx.userId, body } });
    await tx.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: now } });
    await tx.conversationParticipant.upsert({ where: { conversationId_userId: { conversationId, userId: ctx.userId } }, create: { conversationId, userId: ctx.userId, lastReadAt: now }, update: { lastReadAt: now } });
    await notifyTenant(tx, ctx.organizationId, c.tenantId, newMessage(body), ctx.userId);
    return m;
  });
}
