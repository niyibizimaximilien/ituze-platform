"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/action-state";
import { requireActor } from "@/server/auth/current";
import { markAllRead } from "@/server/services/notifications";

export async function markAllReadAction(_: FormState, _form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const n = await markAllRead(actor);
  revalidatePath("/", "layout");
  return { message: n ? `${n} marked as read.` : "Nothing unread." };
}
