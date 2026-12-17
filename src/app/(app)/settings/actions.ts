"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import { currentSessionToken, requireActor } from "@/server/auth/current";
import { hashToken } from "@/server/auth/tokens";
import { echo, failure, formObject, optText, reqInt, reqText, zodFieldErrors } from "@/server/action-helpers";
import { changePassword } from "@/server/services/auth";
import { savePreferences } from "@/server/services/notifications";
import { signOutOtherSessions, updateOrganization, updateProfile, updateSettings } from "@/server/services/settings";
import { deleteStoredFile, pickedFile, saveImage } from "@/server/storage";

const profile = z.object({ fullName: reqText("Enter your full name.", 120), phone: optText(30) });

export async function updateProfileAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const p = profile.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  let url: string | null = null;
  try {
    const file = pickedFile(form.get("photo"));
    if (file) url = await saveImage(actor.organizationId, "avatars", file);
    const { oldAvatar } = await updateProfile(actor, p.data, url ?? undefined);
    if (url && oldAvatar) await deleteStoredFile(oldAvatar).catch(() => {});
  } catch (e) {
    if (url) await deleteStoredFile(url);
    return failure(e, form);
  }
  revalidatePath("/", "layout");
  return { message: "Profile saved." };
}

const pw = z.object({ currentPassword: reqText("Enter your current password.", 200), newPassword: reqText("Enter a new password.", 200), confirm: reqText("Type the new password again.", 200) });

export async function changePasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const p = pw.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error) };
  if (p.data.newPassword !== p.data.confirm) return { fieldErrors: { confirm: "The two new passwords don't match." } };
  try {
    await changePassword(actor.userId, p.data.currentPassword, p.data.newPassword, (await currentSessionToken()) ?? undefined);
  } catch (e) {
    const r = failure(e, form);
    return { ...r, values: undefined };
  }
  revalidatePath("/settings/security");
  return { message: "Password changed. Other devices were signed out." };
}

export async function signOutOthersAction(): Promise<FormState> {
  const actor = await requireActor();
  const token = await currentSessionToken();
  const n = await signOutOtherSessions(actor, token ? hashToken(token) : null);
  revalidatePath("/settings/security");
  return { message: n ? `Signed out of ${n} other ${n === 1 ? "device" : "devices"}.` : "No other devices were signed in." };
}

export async function savePreferencesAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  await savePreferences(actor, new Set(form.getAll("types").map(String)));
  revalidatePath("/settings/notifications");
  return { message: "Notification choices saved." };
}

const org = z.object({
  name: reqText("Enter the organization name.", 120), businessType: optText(80), email: z.preprocess((v) => (v === "" ? null : v), z.string().trim().email("Enter a valid email.").max(200).nullable().optional()),
  phone: optText(30), address: optText(200), district: optText(60), sector: optText(60), city: optText(60),
});

export async function updateOrganizationAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("org.manage");
  const p = org.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  let url: string | null = null;
  try {
    const file = pickedFile(form.get("logo"));
    if (file) url = await saveImage(actor.organizationId, "branding", file, "logo");
    const { oldLogo } = await updateOrganization(actor, p.data, url ?? undefined);
    if (url && oldLogo) await deleteStoredFile(oldLogo).catch(() => {});
  } catch (e) {
    if (url) await deleteStoredFile(url);
    return failure(e, form);
  }
  revalidatePath("/", "layout");
  return { message: "Organization details saved." };
}

const rules = z.object({
  gracePeriodDays: reqInt("Grace days must be 0 to 60.", 0, 60),
});

export async function updateRentRulesAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("org.manage");
  const p = rules.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  try { await updateSettings(actor, p.data); } catch (e) { return failure(e, form); }
  revalidatePath("/settings", "layout");
  return { message: "Rent rules saved. They apply to new leases." };
}

const pay = z.object({
  momoNumber: optText(30), momoName: optText(120), momoCode: optText(30), bankName: optText(120), bankAccountName: optText(120), bankAccountNumber: optText(60), receiptNote: optText(300),
});

export async function updatePaymentDetailsAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("org.manage");
  const p = pay.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  const d = Object.fromEntries(Object.entries(p.data).map(([k, v]) => [k, v ?? null]));
  try { await updateSettings(actor, { payment: d }); } catch (e) { return failure(e, form); }
  revalidatePath("/settings", "layout");
  return { message: "Payment details saved. They now print on every receipt." };
}
