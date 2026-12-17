"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import { currentSessionToken, tenantOrThrow } from "@/server/auth/current";
import { echo, failure, formObject, optText, reqDate, reqInt, reqText, zodFieldErrors } from "@/server/action-helpers";
import { changePassword } from "@/server/services/auth";
import { markAllRead, savePreferences } from "@/server/services/notifications";
import { PORTAL_METHODS, reportRepair, sendToManager, submitPayment } from "@/server/services/portal";
import { CATEGORIES, PRIORITIES } from "@/server/services/maintenance";
import { deleteStoredFile, pickedFile, saveImage, saveImages } from "@/server/storage";

const pay = z.object({
  leaseId: reqText("Choose the lease you are paying for.", 60),
  amount: reqInt("Enter the amount you sent.", 1),
  method: z.enum(PORTAL_METHODS, { error: "Choose how you paid." }),
  transactionRef: reqText("Enter the transaction ID from your MoMo or bank message.", 80),
  paidAt: reqDate("Enter the date you paid."),
  notes: optText(500),
  idempotencyKey: optText(80),
});

export async function submitPaymentAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await tenantOrThrow();
  const p = pay.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  let id: string;
  let proofUrl: string | null = null;
  try {
    const file = pickedFile(form.get("proof"));
    if (file) proofUrl = await saveImage(ctx.organizationId, "payment-proofs", file, "proof");
    const proof = file && proofUrl ? { url: proofUrl, name: file.name, type: proofUrl.endsWith(".png") ? "image/png" : proofUrl.endsWith(".webp") ? "image/webp" : "image/jpeg", size: file.size } : null;
    id = (await submitPayment(ctx, p.data, proof)).id;
  } catch (e) {
    await deleteStoredFile(proofUrl);
    return failure(e, form);
  }
  revalidatePath("/portal", "layout");
  redirect(`/portal/payments/${id}?sent=1`);
}

const repair = z.object({
  unitId: reqText("Choose your unit.", 60),
  title: reqText("Say in a few words what is wrong.", 120),
  description: optText(2000),
  category: z.enum(CATEGORIES, { error: "Choose what kind of problem it is." }),
  priority: z.enum(PRIORITIES, { error: "Say how urgent it is." }),
});

export async function reportRepairAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await tenantOrThrow();
  const p = repair.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  let id: string;
  let photos: Awaited<ReturnType<typeof saveImages>> = [];
  try {
    photos = await saveImages(ctx.organizationId, "maintenance", form.getAll("photos"), 5);
    id = (await reportRepair(ctx, p.data, photos)).id;
  } catch (e) {
    await Promise.all(photos.map((ph) => deleteStoredFile(ph.url)));
    return failure(e, form);
  }
  revalidatePath("/portal", "layout");
  redirect(`/portal/repairs/${id}?sent=1`);
}

export async function sendMessageAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await tenantOrThrow();
  try {
    await sendToManager(ctx, String(form.get("body") ?? ""));
  } catch (e) {
    return failure(e, form);
  }
  revalidatePath("/portal/messages");
  return { message: "sent" };
}

const pw = z.object({ currentPassword: reqText("Enter your current password.", 200), newPassword: reqText("Enter a new password.", 200), confirm: reqText("Type the new password again.", 200) });

export async function changePasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await tenantOrThrow();
  const p = pw.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error) };
  if (p.data.newPassword !== p.data.confirm) return { fieldErrors: { confirm: "The two new passwords don't match." } };
  try {
    await changePassword(ctx.userId, p.data.currentPassword, p.data.newPassword, (await currentSessionToken()) ?? undefined);
  } catch (e) {
    return { ...failure(e, form), values: undefined };
  }
  return { message: "Password changed. Other devices were signed out." };
}

export async function markAllReadAction(): Promise<FormState> {
  const ctx = await tenantOrThrow();
  const n = await markAllRead(ctx);
  revalidatePath("/portal", "layout");
  return { message: n ? `${n} marked as read.` : "Nothing unread." };
}

export async function savePreferencesAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await tenantOrThrow();
  await savePreferences(ctx, new Set(form.getAll("types").map(String)));
  revalidatePath("/portal/account");
  return { message: "Notification choices saved." };
}
