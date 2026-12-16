"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import { requireActor } from "@/server/auth/current";
import { echo, failure, formObject, optFloat, optInt, optText, reqInt, reqText, zodFieldErrors } from "@/server/action-helpers";
import { createUnits, MANUAL_UNIT_STATUSES, updateUnit, type UnitInput } from "@/server/services/units";
import { deleteStoredFile, pickedFile, saveImage } from "@/server/storage";

const schema = z.object({
  name: reqText("Enter the unit name or number, e.g. A1.", 40),
  floor: optText(40),
  section: optText(40),
  unitType: optText(40),
  bedrooms: optInt("Enter a number of bedrooms.", 0, 50),
  bathrooms: optInt("Enter a number of bathrooms.", 0, 50),
  sizeSqm: optFloat("Enter the size in m²."),
  rentAmount: reqInt("Enter the monthly rent in francs.", 1),
  status: z.enum(MANUAL_UNIT_STATUSES, { error: "Choose a status." }),
  description: optText(1000),
});

export async function createUnitsAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("units.manage");
  const parsed = schema.safeParse(formObject(form));
  const propertyId = String(form.get("propertyId") ?? "");
  const count = Number(form.get("count") || 1);
  const errors = parsed.success ? {} : zodFieldErrors(parsed.error);
  if (!propertyId) errors.propertyId = "Choose the property.";
  if (!Number.isInteger(count) || count < 1 || count > 100) errors.count = "Enter between 1 and 100.";
  if (!parsed.success || Object.keys(errors).length) return { fieldErrors: errors, values: echo(form) };
  let photo: string | null = null;
  try {
    const file = pickedFile(form.get("photo"));
    if (file) photo = await saveImage(actor.organizationId, "units", file);
    await createUnits(actor, propertyId, { ...(parsed.data as UnitInput), imageUrl: photo }, count);
  } catch (e) {
    await deleteStoredFile(photo);
    return failure(e, form);
  }
  revalidatePath(`/properties/${propertyId}`);
  redirect(`/units?property=${propertyId}&added=${count}`);
}

export async function updateUnitAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("units.manage");
  const parsed = schema.safeParse(formObject(form));
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error), values: echo(form) };
  let photo: string | null = null;
  try {
    const file = pickedFile(form.get("photo"));
    if (file) photo = await saveImage(actor.organizationId, "units", file);
    const { before } = await updateUnit(actor, id, { ...(parsed.data as UnitInput), ...(photo ? { imageUrl: photo } : {}) });
    if (photo && before.imageUrl) await deleteStoredFile(before.imageUrl);
  } catch (e) {
    await deleteStoredFile(photo);
    return failure(e, form);
  }
  revalidatePath(`/units/${id}`);
  redirect(`/units/${id}?saved=1`);
}
