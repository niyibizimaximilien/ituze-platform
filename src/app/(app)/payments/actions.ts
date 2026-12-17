"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import { actorOrThrow, requireActor } from "@/server/auth/current";
import { echo, failure, formObject, optText, reqDate, reqInt, reqText, zodFieldErrors } from "@/server/action-helpers";
import { markReceiptShared, PAYMENT_METHODS, recordPayment, rejectPayment, reversePayment, verifyPayment } from "@/server/services/payments";

const paymentSchema = z.object({
  leaseId: z.string({ error: "Choose the tenant who paid." }).min(1, "Choose the tenant who paid."),
  amount: reqInt("Enter the amount paid in francs.", 1),
  method: z.enum(PAYMENT_METHODS, { error: "Choose how they paid." }),
  paidAt: reqDate("Choose the payment date."),
  transactionRef: optText(80),
  scheduleId: optText(40),
  notes: optText(1000),
  idempotencyKey: optText(80),
});

function touch() {
  for (const p of ["/payments", "/dashboard", "/tenants", "/leases", "/arrears", "/units/occupied"]) revalidatePath(p);
}

export async function recordPaymentAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("payments.record");
  const p = paymentSchema.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  // Payment date is a calendar day; store it at Kigali noon so it never slips a day in reports.
  const paidAt = new Date(p.data.paidAt.getTime() + 10 * 3600_000);
  let id: string;
  try {
    const payment = await recordPayment(actor, { ...p.data, paidAt });
    id = payment.id;
  } catch (e) {
    return failure(e, form);
  }
  touch();
  redirect(`/payments/${id}?recorded=1`);
}

export async function verifyPaymentAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("payments.verify");
  try {
    await verifyPayment(actor, id);
  } catch (e) {
    return failure(e, form);
  }
  touch();
  redirect(`/payments/${id}?verified=1`);
}

const reasonSchema = z.object({ reason: reqText("Say why.", 500) });

export async function rejectPaymentAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("payments.verify");
  const p = reasonSchema.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  try {
    await rejectPayment(actor, id, p.data.reason);
  } catch (e) {
    return failure(e, form);
  }
  touch();
  redirect(`/payments/${id}?rejected=1`);
}

export async function reversePaymentAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("payments.verify");
  const p = reasonSchema.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  try {
    await reversePayment(actor, id, p.data.reason);
  } catch (e) {
    return failure(e, form);
  }
  touch();
  redirect(`/payments/${id}?reversed=1`);
}

/** Called as the WhatsApp / SMS / print share opens: records when and how the receipt went out. */
export async function shareReceiptAction(paymentId: string, channel: string) {
  const actor = await actorOrThrow();
  await markReceiptShared(actor, paymentId, channel.slice(0, 120));
  revalidatePath(`/payments/${paymentId}`);
}
