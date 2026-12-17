import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db/client";
import { assertCan, DomainError, type ActorContext } from "../auth/context";
import { audit } from "../audit";
import { normalisePhone } from "@/lib/phone";

/** Organization preferences kept in Organization.settings (JSON). */
export const orgSettingsSchema = z.object({
  gracePeriodDays: z.number().int().min(0).max(60).default(5),
  defaultDueDay: z.number().int().min(1).max(28).default(1),
  leaseExpiringWindowDays: z.number().int().min(7).max(120).default(30),
  payment: z.object({
    momoNumber: z.string().nullable().default(null),
    momoName: z.string().nullable().default(null),
    momoCode: z.string().nullable().default(null),
    bankName: z.string().nullable().default(null),
    bankAccountName: z.string().nullable().default(null),
    bankAccountNumber: z.string().nullable().default(null),
    receiptNote: z.string().nullable().default(null),
  }).default({ momoNumber: null, momoName: null, momoCode: null, bankName: null, bankAccountName: null, bankAccountNumber: null, receiptNote: null }),
});
export type OrgSettings = z.infer<typeof orgSettingsSchema>;

export function readSettings(json: unknown): OrgSettings {
  const p = orgSettingsSchema.safeParse(json ?? {});
  return p.success ? p.data : orgSettingsSchema.parse({});
}

export async function orgSettings(organizationId: string) {
  const o = await db.organization.findUnique({ where: { id: organizationId }, select: { settings: true } });
  return readSettings(o?.settings);
}

export async function getAccount(ctx: ActorContext) {
  const [user, membership, org] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: ctx.userId }, select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true, createdAt: true, lastLoginAt: true, emailVerifiedAt: true } }),
    db.membership.findUniqueOrThrow({ where: { id: ctx.membershipId }, select: { title: true, role: { select: { name: true } } } }),
    db.organization.findUniqueOrThrow({ where: { id: ctx.organizationId } }),
  ]);
  return { user, roleName: membership.title ?? membership.role.name, org, settings: readSettings(org.settings) };
}

export async function updateProfile(ctx: ActorContext, input: { fullName: string; phone?: string | null }, avatarUrl?: string | null) {
  const fullName = input.fullName.trim();
  if (fullName.length < 2) throw new DomainError("Enter your full name.", "fullName");
  let phone: string | null = null;
  if (input.phone?.trim()) {
    phone = normalisePhone(input.phone);
    if (!phone) throw new DomainError("Enter a valid phone number, e.g. 0788 123 456.", "phone");
  }
  const before = await db.user.findUniqueOrThrow({ where: { id: ctx.userId }, select: { fullName: true, phone: true, avatarUrl: true } });
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: ctx.userId }, data: { fullName, phone, ...(avatarUrl !== undefined ? { avatarUrl } : {}) } });
    await audit(tx, ctx, { action: "user.profile", entityType: "User", entityId: ctx.userId, before, after: { fullName, phone } });
  });
  return { oldAvatar: avatarUrl !== undefined ? before.avatarUrl : null };
}

export type OrgInput = { name: string; businessType?: string | null; email?: string | null; phone?: string | null; address?: string | null; district?: string | null; sector?: string | null; city?: string | null };

export async function updateOrganization(ctx: ActorContext, input: OrgInput, logoUrl?: string | null) {
  assertCan(ctx, "org.manage");
  const name = input.name.trim();
  if (name.length < 2) throw new DomainError("Enter the organization name.", "name");
  let phone: string | null = null;
  if (input.phone?.trim()) {
    phone = normalisePhone(input.phone);
    if (!phone) throw new DomainError("Enter a valid phone number.", "phone");
  }
  const before = await db.organization.findUniqueOrThrow({ where: { id: ctx.organizationId } });
  await db.$transaction(async (tx) => {
    await tx.organization.update({
      where: { id: ctx.organizationId },
      data: { name, businessType: input.businessType ?? null, email: input.email?.toLowerCase() ?? null, phone, address: input.address ?? null, district: input.district ?? null, sector: input.sector ?? null, city: input.city ?? null, ...(logoUrl !== undefined ? { logoUrl } : {}) },
    });
    await audit(tx, ctx, { action: "org.update", entityType: "Organization", entityId: ctx.organizationId, before: { name: before.name, email: before.email, phone: before.phone }, after: { name, email: input.email, phone } });
  });
  return { oldLogo: logoUrl !== undefined ? before.logoUrl : null };
}

/** Save part of the settings JSON (rent rules or payment details). */
export async function updateSettings(ctx: ActorContext, patch: Partial<Omit<OrgSettings, "payment">> & { payment?: Partial<OrgSettings["payment"]> }) {
  assertCan(ctx, "org.manage");
  const org = await db.organization.findUniqueOrThrow({ where: { id: ctx.organizationId }, select: { settings: true } });
  const cur = readSettings(org.settings);
  const raw = (org.settings && typeof org.settings === "object" ? org.settings : {}) as Record<string, unknown>;
  const next = orgSettingsSchema.parse({ ...cur, ...patch, payment: { ...cur.payment, ...(patch.payment ?? {}) } });
  if (next.payment.momoNumber) {
    const n = normalisePhone(next.payment.momoNumber);
    if (!n) throw new DomainError("Enter a valid mobile money number.", "momoNumber");
    next.payment.momoNumber = n;
  }
  await db.$transaction(async (tx) => {
    await tx.organization.update({ where: { id: ctx.organizationId }, data: { settings: { ...raw, ...next } as unknown as Prisma.InputJsonValue } });
    await audit(tx, ctx, { action: "org.settings", entityType: "Organization", entityId: ctx.organizationId, before: cur, after: next });
  });
  return next;
}

export async function securityOverview(ctx: ActorContext, currentSessionId: string | null) {
  const [sessions, activity] = await Promise.all([
    db.session.findMany({ where: { userId: ctx.userId, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: "desc" }, select: { id: true, lastSeenAt: true, createdAt: true, ipAddress: true, userAgent: true } }),
    db.auditLog.findMany({ where: { actorId: ctx.userId, action: { startsWith: "auth." } }, orderBy: { createdAt: "desc" }, take: 12, select: { id: true, action: true, createdAt: true, ipAddress: true, userAgent: true } }),
  ]);
  return { sessions: sessions.map((s) => ({ ...s, current: s.id === currentSessionId })), activity };
}

/** Sign out everywhere except this device. */
export async function signOutOtherSessions(ctx: ActorContext, currentSessionId: string | null) {
  const r = await db.session.deleteMany({ where: { userId: ctx.userId, ...(currentSessionId ? { id: { not: currentSessionId } } : {}) } });
  await audit(db, ctx, { action: "auth.sessions_revoked", entityType: "User", entityId: ctx.userId, after: { count: r.count } });
  return r.count;
}

/** Friendly device name from a user-agent string. */
export function deviceName(ua: string | null) {
  if (!ua) return "Unknown device";
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iPhone / iPad" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "Device";
  const br = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${br} on ${os}`;
}
