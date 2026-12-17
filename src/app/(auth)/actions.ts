"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import { DomainError } from "@/server/auth/context";
import { endSession, startSession } from "@/server/auth/current";
import { appUrl, sendMail } from "@/server/mail";
import {
  acceptInvitation, authenticate, createEmailVerification, registerOwner, requestPasswordReset, resetPassword, verifyEmail,
} from "@/server/services/auth";
import { acceptTenantLink } from "@/server/services/tenant-access";

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

function values(form: FormData, ...keys: string[]) {
  return Object.fromEntries(keys.map((k) => [k, String(form.get(k) ?? "")]));
}

function safeNext(next: FormDataEntryValue | null) {
  const n = typeof next === "string" ? next : "";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard";
}

const loginSchema = z.object({
  email: z.string().trim().min(3, "Enter your email or phone number."),
  password: z.string().min(1, "Enter your password."),
});

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: values(form, "email") };
  const result = await authenticate(parsed.data.email, parsed.data.password);
  if (!result.ok) return { error: loginError(result), values: values(form, "email") };
  await startSession(result.userId, result.organizationId);
  const next = safeNext(form.get("next"));
  // Platform admins land on the console unless they were sent somewhere specific.
  if (result.isPlatformAdmin && (!result.organizationId || next === "/dashboard" || next.startsWith("/admin"))) {
    redirect(next.startsWith("/admin") ? next : "/admin");
  }
  if (!result.organizationId) redirect("/no-access");
  // Tenants go to their portal unless they were sent to sign in from a portal page or a receipt.
  redirect(result.isTenant && !next.startsWith("/portal") && !next.startsWith("/receipts") ? "/portal" : next);
}

function support() {
  const email = process.env.SUPPORT_EMAIL?.trim();
  return email ? `Ituze support (${email})` : "Ituze support";
}

/** What a refused sign-in tells the person. Plain and specific, with the next step. */
function loginError(result: Extract<Awaited<ReturnType<typeof authenticate>>, { ok: false }>): string {
  switch (result.reason) {
    case "locked": return "Too many attempts. Your account is locked for 15 minutes.";
    case "inactive": return "This account has been deactivated. Contact your administrator.";
    case "suspended": return `Your Ituze account has been suspended, so you can't sign in right now. Contact ${support()} to restore access.`;
    case "org_suspended":
      return result.isTenant
        ? `${result.organizationName}'s Ituze account is paused right now, so the tenant portal is closed. Your lease and payment records are safe. Please pay and contact your landlord directly until it reopens.`
        : `${result.organizationName}'s Ituze account has been suspended, so its team can't sign in right now. The account owner should contact ${support()} to restore access.`;
    default: return "Incorrect email, phone or password.";
  }
}

const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(120),
  organizationName: z.string().trim().min(2, "Enter your company or portfolio name.").max(120),
  email: z.email("Enter a valid email address."),
  phone: z.string().trim().regex(/^\+?[0-9 ]{9,15}$/, "Enter a valid phone number.").optional().or(z.literal("")),
  password: z.string().min(8, "Use at least 8 characters."),
});

export async function registerAction(_: FormState, form: FormData): Promise<FormState> {
  const raw = values(form, "fullName", "organizationName", "email", "phone", "password");
  const parsed = registerSchema.safeParse(raw);
  const keep = { ...raw, password: "" };
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: keep };
  try {
    const { user, organization } = await registerOwner(parsed.data);
    const token = await createEmailVerification(user.id);
    await sendMail({
      to: user.email,
      subject: "Confirm your Ituze email",
      text: `Hi ${user.fullName},\n\nConfirm your email to finish setting up ${organization.name}:\n${appUrl(`/verify-email?token=${token}`)}\n\nThis link expires in 48 hours.`,
    });
    await startSession(user.id, organization.id);
  } catch (e) {
    if (e instanceof DomainError) return { error: e.field ? null : e.message, fieldErrors: e.field ? { [e.field]: e.message } : undefined, values: keep };
    throw e;
  }
  redirect("/dashboard?welcome=1");
}

export async function forgotPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ email: z.email("Enter a valid email address.") }).safeParse({ email: form.get("email") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: values(form, "email") };
  const issued = await requestPasswordReset(parsed.data.email);
  if (issued) {
    await sendMail({
      to: parsed.data.email,
      subject: "Reset your Ituze password",
      text: `Someone asked to reset your Ituze password. If it was you, open this link within 1 hour:\n${appUrl(`/reset-password?token=${issued.token}`)}\n\nIf not, you can ignore this email.`,
    });
  }
  // Same answer either way, so the form can't be used to discover accounts.
  return { message: "If an account exists for that email, a reset link is on its way. It expires in 1 hour." };
}

export async function resetPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z
    .object({ token: z.string().min(10), password: z.string().min(8, "Use at least 8 characters."), confirm: z.string() })
    .refine((d) => d.password === d.confirm, { message: "Passwords don't match.", path: ["confirm"] })
    .safeParse({ token: form.get("token"), password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  try {
    await resetPassword(parsed.data.token, parsed.data.password);
  } catch (e) {
    if (e instanceof DomainError) return e.field ? { fieldErrors: { [e.field]: e.message } } : { error: e.message };
    throw e;
  }
  redirect("/login?reset=1");
}

export async function acceptInviteAction(_: FormState, form: FormData): Promise<FormState> {
  const raw = values(form, "token", "fullName", "phone", "password");
  try {
    const { userId, organizationId } = await acceptInvitation(raw.token, { fullName: raw.fullName, phone: raw.phone, password: raw.password });
    await startSession(userId, organizationId);
  } catch (e) {
    if (e instanceof DomainError) {
      return { ...(e.field ? { fieldErrors: { [e.field]: e.message } } : { error: e.message }), values: { ...raw, password: "" } };
    }
    throw e;
  }
  redirect("/dashboard");
}

export async function joinPortalAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z
    .object({ token: z.string().min(10), password: z.string().min(8, "Use at least 8 characters."), confirm: z.string() })
    .refine((d) => d.password === d.confirm, { message: "Passwords don't match.", path: ["confirm"] })
    .safeParse({ token: form.get("token"), password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  try {
    const { userId, organizationId } = await acceptTenantLink(parsed.data.token, parsed.data.password);
    await startSession(userId, organizationId);
  } catch (e) {
    if (e instanceof DomainError) return e.field ? { fieldErrors: { [e.field]: e.message } } : { error: e.message };
    throw e;
  }
  redirect("/portal?welcome=1");
}

export async function verifyEmailToken(token: string) {
  try {
    await verifyEmail(token);
    return { ok: true as const };
  } catch (e) {
    if (e instanceof DomainError) return { ok: false as const, message: e.message };
    throw e;
  }
}

export async function signOutAction() {
  await endSession();
  redirect("/login");
}
