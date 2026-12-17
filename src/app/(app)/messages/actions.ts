"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import { requireActor } from "@/server/auth/current";
import { echo, failure, formObject, optText, reqText, zodFieldErrors } from "@/server/action-helpers";
import { sendMessage, startConversation } from "@/server/services/messages";

const start = z.object({ to: z.enum(["tenant", "team"]), tenantId: optText(40), subject: optText(160), body: reqText("Write a message.", 4000) });

export async function startConversationAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("messages.use");
  const p = start.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  let id: string;
  try {
    ({ id } = await startConversation(actor, {
      tenantId: p.data.to === "tenant" ? p.data.tenantId ?? null : null,
      memberIds: p.data.to === "team" ? form.getAll("memberIds").map(String) : [],
      subject: p.data.subject, body: p.data.body,
    }));
  } catch (e) {
    return failure(e, form);
  }
  revalidatePath("/messages");
  redirect(`/messages/${id}`);
}

const send = z.object({ body: reqText("Write a message.", 4000) });

export async function sendMessageAction(conversationId: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("messages.use");
  const p = send.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  try {
    await sendMessage(actor, conversationId, p.data.body);
  } catch (e) {
    return failure(e, form);
  }
  revalidatePath(`/messages/${conversationId}`);
  revalidatePath("/messages");
  return { message: "sent" };
}
