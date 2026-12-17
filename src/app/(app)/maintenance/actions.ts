"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import { requireActor, actorOrThrow } from "@/server/auth/current";
import { echo, failure, formObject, optInt, optText, reqText, zodFieldErrors } from "@/server/action-helpers";
import { addPhotos, assignTechnician, CATEGORIES, createRequest, PRIORITIES, updateStatus } from "@/server/services/maintenance";
import { deleteStoredFile, saveImages } from "@/server/storage";

const requestSchema = z.object({
  propertyId: z.string({ error: "Choose the property." }).min(1, "Choose the property."),
  unitId: optText(40),
  title: reqText("Say what needs fixing.", 120),
  description: optText(2000),
  category: z.enum(CATEGORIES, { error: "Choose a category." }),
  priority: z.enum(PRIORITIES, { error: "Choose a priority." }),
  estimatedCost: optInt("Enter the estimate in francs.", 0),
});

function touch(id?: string) {
  for (const p of ["/maintenance", "/dashboard", "/expenses", "/reports"]) revalidatePath(p);
  if (id) revalidatePath(`/maintenance/${id}`);
}

export async function createRequestAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("maintenance.create");
  const p = requestSchema.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  let saved: Awaited<ReturnType<typeof saveImages>> = [];
  let id: string;
  try {
    saved = await saveImages(actor.organizationId, "maintenance", form.getAll("photos"), 4);
    const r = await createRequest(actor, p.data, saved);
    id = r.id;
  } catch (e) {
    await Promise.all(saved.map((s) => deleteStoredFile(s.url)));
    return failure(e, form);
  }
  touch();
  redirect(`/maintenance/${id}?created=1`);
}

export async function addPhotosAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await actorOrThrow();
  let saved: Awaited<ReturnType<typeof saveImages>> = [];
  try {
    saved = await saveImages(actor.organizationId, "maintenance", form.getAll("photos"), 4);
    if (!saved.length) return { fieldErrors: { photos: "Choose at least one photo." } };
    await addPhotos(actor, id, saved);
  } catch (e) {
    await Promise.all(saved.map((s) => deleteStoredFile(s.url)));
    return failure(e, form);
  }
  touch(id);
  redirect(`/maintenance/${id}?photos=1`);
}

const assignSchema = z.object({ membershipId: z.string({ error: "Choose a technician." }).min(1, "Choose a technician."), note: optText(500) });

export async function assignAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("maintenance.assign");
  const p = assignSchema.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  try {
    await assignTechnician(actor, id, p.data.membershipId, p.data.note);
  } catch (e) {
    return failure(e, form);
  }
  touch(id);
  redirect(`/maintenance/${id}?assigned=1`);
}

const statusSchema = z.object({
  to: z.enum(["SUBMITTED", "APPROVED", "IN_PROGRESS", "COMPLETED", "REJECTED"], { error: "Choose the new status." }),
  note: optText(1000),
  actualCost: optInt("Enter the cost in francs.", 0),
  rejectedReason: optText(500),
  recordExpense: z.preprocess((v) => v === "on" || v === "1", z.boolean()),
  vendor: optText(120),
});

export async function updateStatusAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await actorOrThrow();
  const p = statusSchema.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  try {
    await updateStatus(actor, id, p.data);
  } catch (e) {
    return failure(e, form);
  }
  touch(id);
  redirect(`/maintenance/${id}?updated=1`);
}
