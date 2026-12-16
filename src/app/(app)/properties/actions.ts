"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import { requireActor } from "@/server/auth/current";
import { echo, failure, formObject, optInt, optText, reqText, zodFieldErrors } from "@/server/action-helpers";
import { archiveProperty, createProperty, updateProperty, type PropertyInput } from "@/server/services/properties";
import { deleteStoredFile, pickedFile, saveImage } from "@/server/storage";

const schema = z.object({
  name: reqText("Enter the property name."),
  address: reqText("Enter where the property is.", 200),
  district: optText(60),
  sector: optText(60),
  description: optText(1000),
  propertyTypeId: optText(40),
  plannedUnits: optInt("Enter a number of units between 1 and 500.", 1, 500),
  rentMin: optInt("Enter the rent as a whole number of francs.", 0),
  rentMax: optInt("Enter the rent as a whole number of francs.", 0),
});

function parse(form: FormData) {
  return schema.safeParse(formObject(form));
}

export async function createPropertyAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("properties.manage");
  const parsed = parse(form);
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error), values: echo(form) };
  let id: string;
  let photo: string | null = null;
  try {
    const file = pickedFile(form.get("photo"));
    if (file) photo = await saveImage(actor.organizationId, "properties", file);
    const p = await createProperty(actor, { ...(parsed.data as PropertyInput), coverImageUrl: photo });
    id = p.id;
  } catch (e) {
    await deleteStoredFile(photo);
    return failure(e, form);
  }
  revalidatePath("/properties");
  redirect(`/properties/${id}?created=1`);
}

export async function updatePropertyAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("properties.manage");
  const parsed = parse(form);
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error), values: echo(form) };
  let photo: string | null = null;
  try {
    const file = pickedFile(form.get("photo"));
    if (file) photo = await saveImage(actor.organizationId, "properties", file);
    const { before } = await updateProperty(actor, id, { ...(parsed.data as PropertyInput), ...(photo ? { coverImageUrl: photo } : {}) });
    if (photo && before.coverImageUrl) await deleteStoredFile(before.coverImageUrl);
  } catch (e) {
    await deleteStoredFile(photo);
    return failure(e, form);
  }
  revalidatePath(`/properties/${id}`);
  redirect(`/properties/${id}?saved=1`);
}

export async function archivePropertyAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("properties.archive");
  try {
    await archiveProperty(actor, id);
  } catch (e) {
    return failure(e, form);
  }
  revalidatePath("/properties");
  redirect("/properties?archived=1");
}
