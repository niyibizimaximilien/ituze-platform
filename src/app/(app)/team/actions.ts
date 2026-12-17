"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import { requireActor } from "@/server/auth/current";
import { echo, failure, formObject, optText, reqText, zodFieldErrors } from "@/server/action-helpers";
import { deleteRole, invite, resetRole, revokeInvitation, saveRole, setMemberStatus, updateMember } from "@/server/services/team";

const inviteSchema = z.object({
  email: z.string({ error: "Enter an email address." }).trim().email("Enter a valid email address.").max(200),
  fullName: optText(120),
  roleId: reqText("Choose a role.", 40),
  access: z.enum(["all", "some"]).default("all"),
});

export type InviteState = FormState & { link?: string; delivered?: boolean; email?: string; orgName?: string; roleName?: string };

export async function inviteAction(_: InviteState, form: FormData): Promise<InviteState> {
  const actor = await requireActor("team.manage");
  const p = inviteSchema.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  const propertyIds = p.data.access === "some" ? form.getAll("propertyIds").map(String) : [];
  if (p.data.access === "some" && !propertyIds.length) return { fieldErrors: { propertyIds: "Pick at least one property." }, values: echo(form) };
  try {
    const r = await invite(actor, { email: p.data.email, fullName: p.data.fullName ?? undefined, roleId: p.data.roleId, propertyIds });
    revalidatePath("/team");
    return { message: "invited", link: r.link, delivered: r.delivered, email: r.invitation.email, orgName: r.orgName, roleName: r.roleName };
  } catch (e) {
    return failure(e, form);
  }
}

const memberSchema = z.object({ roleId: reqText("Choose a role.", 40), title: optText(80), access: z.enum(["all", "some"]).default("all") });

export async function updateMemberAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("team.manage");
  const p = memberSchema.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  try {
    await updateMember(actor, id, { roleId: p.data.roleId, title: p.data.title, allProperties: p.data.access === "all", propertyIds: form.getAll("propertyIds").map(String) });
  } catch (e) {
    return failure(e, form);
  }
  revalidatePath("/team");
  redirect(`/team/${id}?saved=1`);
}

export async function deactivateMemberAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("team.manage");
  try { await setMemberStatus(actor, id, "DEACTIVATED"); } catch (e) { return failure(e, form); }
  revalidatePath("/team");
  redirect(`/team/${id}?deactivated=1`);
}

export async function reactivateMemberAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("team.manage");
  try { await setMemberStatus(actor, id, "ACTIVE"); } catch (e) { return failure(e, form); }
  revalidatePath("/team");
  redirect(`/team/${id}?reactivated=1`);
}

export async function revokeInviteAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("team.manage");
  try { await revokeInvitation(actor, id); } catch (e) { return failure(e, form); }
  revalidatePath("/team");
  return { message: "Invitation cancelled." };
}

const roleSchema = z.object({ name: reqText("Name the role.", 60), description: optText(200) });

export async function saveRoleAction(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("roles.manage");
  const p = roleSchema.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  let roleId: string;
  try {
    roleId = (await saveRole(actor, id, { ...p.data, permissions: form.getAll("permissions").map(String) })).id;
  } catch (e) {
    return failure(e, form);
  }
  revalidatePath("/team", "layout");
  redirect(`/team/roles/${roleId}?saved=1`);
}

export async function deleteRoleAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("roles.manage");
  try { await deleteRole(actor, id); } catch (e) { return failure(e, form); }
  revalidatePath("/team", "layout");
  redirect("/team/roles?deleted=1");
}

export async function resetRoleAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("roles.manage");
  try { await resetRole(actor, id); } catch (e) { return failure(e, form); }
  revalidatePath("/team", "layout");
  redirect(`/team/roles/${id}?reset=1`);
}
