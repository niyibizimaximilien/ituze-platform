"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import { actorOrThrow, requireActor } from "@/server/auth/current";
import { echo, failure, formObject, optDate, optInt, optText, zodFieldErrors } from "@/server/action-helpers";
import { FOLLOW_UP_TYPES, logFollowUp, logReminder } from "@/server/services/arrears";

const schema = z.object({
  type: z.enum(FOLLOW_UP_TYPES, { error: "Choose what you did." }),
  leaseId: optText(40),
  note: optText(1000),
  promisedAmount: optInt("Enter the amount in francs.", 1),
  promisedDate: optDate("Choose a valid date."),
});

export async function logFollowUpAction(tenantId: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("arrears.follow_up");
  const p = schema.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  try {
    await logFollowUp(actor, { tenantId, ...p.data });
  } catch (e) {
    return failure(e, form);
  }
  revalidatePath("/arrears");
  redirect(`/arrears/${tenantId}?logged=1`);
}

/** Fired when a WhatsApp/SMS reminder button is pressed; the message itself opens in the user's app. */
export async function logReminderAction(tenantId: string, leaseId: string | null, channel: "WhatsApp" | "SMS", amount: number) {
  const actor = await actorOrThrow();
  await logReminder(actor, { tenantId, leaseId, channel: channel === "SMS" ? "SMS" : "WhatsApp", amount: Math.max(0, Math.round(amount)) });
  revalidatePath("/arrears");
}
