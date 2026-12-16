"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import { normalisePhone } from "@/lib/phone";
import { requireActor } from "@/server/auth/current";
import { echo, failure, formObject, optDate, optInt, optText, reqDate, reqInt, reqText, zodFieldErrors } from "@/server/action-helpers";
import { createTenant, updateTenant, type TenantInput } from "@/server/services/tenants";
import { deleteStoredFile, pickedFile, saveImage } from "@/server/storage";

const phone = (msg: string) => z.string().trim().transform((v, ctx) => {
  const n = normalisePhone(v);
  if (!n) ctx.addIssue({ code: "custom", message: msg });
  return n ?? "";
});
const optPhone = (msg: string) => z.preprocess((v) => (v === "" ? null : v), phone(msg).nullable().optional());

const person = z.object({
  fullName: reqText("Enter the tenant's full name."),
  phone: phone("Enter a valid phone number, e.g. 078 812 3456."),
  email: z.preprocess((v) => (v === "" ? null : v), z.email("Enter a valid email address.").nullable().optional()),
  nationalIdNumber: z.preprocess((v) => (typeof v === "string" ? v.replace(/\s/g, "") || null : v), z.string().max(30, "That ID number is too long.").nullable().optional()),
  occupation: optText(80),
  emergencyContactName: optText(120),
  emergencyContactPhone: optPhone("Enter a valid emergency contact phone."),
  notes: optText(2000),
});

const tenancy = z.object({
  unitId: z.string().min(1),
  moveInDate: reqDate("Choose the move-in date."),
  rentAmount: reqInt("Enter the monthly rent in francs.", 1),
  leaseEndDate: optDate("Choose a valid end date."),
  depositAmount: optInt("Enter the deposit in francs.", 0),
});

export async function createTenantAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("tenants.manage");
  const raw = formObject(form);
  const p = person.safeParse(raw);
  const wantsUnit = !!raw.unitId;
  const t = wantsUnit ? tenancy.safeParse(raw) : null;
  if (!p.success || (t && !t.success)) {
    return { fieldErrors: { ...(p.success ? {} : zodFieldErrors(p.error)), ...(t && !t.success ? zodFieldErrors(t.error) : {}) }, values: echo(form) };
  }
  let photo: string | null = null;
  let id: string;
  try {
    const file = pickedFile(form.get("photo"));
    if (file) photo = await saveImage(actor.organizationId, "tenants", file);
    const tenant = await createTenant(actor, { ...(p.data as TenantInput), photoUrl: photo }, t?.success ? { ...t.data, depositAmount: t.data.depositAmount ?? 0 } : undefined);
    id = tenant.id;
  } catch (e) {
    await deleteStoredFile(photo);
    return failure(e, form);
  }
  revalidatePath("/tenants");
  redirect(`/tenants/${id}?created=1`);
}

export async function updateTenantAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("tenants.manage");
  const p = person.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  let photo: string | null = null;
  try {
    const file = pickedFile(form.get("photo"));
    if (file) photo = await saveImage(actor.organizationId, "tenants", file);
    const { before } = await updateTenant(actor, id, { ...(p.data as TenantInput), ...(photo ? { photoUrl: photo } : {}) });
    if (photo && before.photoUrl) await deleteStoredFile(before.photoUrl);
  } catch (e) {
    await deleteStoredFile(photo);
    return failure(e, form);
  }
  revalidatePath(`/tenants/${id}`);
  redirect(`/tenants/${id}?saved=1`);
}
