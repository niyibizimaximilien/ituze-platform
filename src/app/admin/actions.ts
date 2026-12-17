"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/action-state";
import { platformAdminOrThrow } from "@/server/auth/current";
import { failure } from "@/server/action-helpers";
import { reactivateOrganization, reactivateUser, suspendOrganization, suspendUser } from "@/server/services/platform";

const reason = (form: FormData) => String(form.get("reason") ?? "");

export async function suspendOrgAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  try {
    await suspendOrganization(await platformAdminOrThrow(), id, reason(form));
  } catch (e) {
    return failure(e, form);
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/organizations/${id}?done=suspended`);
}

export async function reactivateOrgAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  try {
    await reactivateOrganization(await platformAdminOrThrow(), id, reason(form));
  } catch (e) {
    return failure(e, form);
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/organizations/${id}?done=reactivated`);
}

export async function suspendUserAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  try {
    await suspendUser(await platformAdminOrThrow(), id, reason(form));
  } catch (e) {
    return failure(e, form);
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/users/${id}?done=suspended`);
}

export async function reactivateUserAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  try {
    await reactivateUser(await platformAdminOrThrow(), id, reason(form));
  } catch (e) {
    return failure(e, form);
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/users/${id}?done=reactivated`);
}
