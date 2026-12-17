"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import { requireActor } from "@/server/auth/current";
import { echo, failure, formObject, optDate, optInt, optText, reqDate, reqInt, reqText, zodFieldErrors } from "@/server/action-helpers";
import { approveLease, createLease, renewLease, terminateLease, updateLeaseTerms } from "@/server/services/leases";

const FREQ = ["MONTHLY", "QUARTERLY", "SEMI_ANNUAL", "ANNUAL"] as const;

const leaseSchema = z.object({
  tenantId: z.string({ error: "Choose a tenant." }).min(1, "Choose a tenant."),
  unitId: z.string({ error: "Choose a unit." }).min(1, "Choose a unit."),
  startDate: reqDate("Choose the start date."),
  endDate: optDate("Choose a valid end date."),
  rentAmount: reqInt("Enter the monthly rent in francs.", 1),
  depositAmount: optInt("Enter the deposit in francs.", 0),
  gracePeriodDays: optInt("Grace days must be 0–31.", 0, 31),
  paymentFrequency: z.enum(FREQ, { error: "Choose how often rent is paid." }),
  occupants: optInt("Occupants must be 1–30.", 1, 30),
  terms: optText(4000),
});

function touch() {
  for (const p of ["/leases", "/dashboard", "/units", "/tenants", "/payments"]) revalidatePath(p);
}

export async function createLeaseAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("leases.manage");
  const p = leaseSchema.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  let id: string;
  try {
    const lease = await createLease(actor, {
      ...p.data, depositAmount: p.data.depositAmount ?? 0, gracePeriodDays: p.data.gracePeriodDays ?? undefined, occupants: p.data.occupants ?? 1,
    });
    id = lease!.id;
  } catch (e) {
    return failure(e, form);
  }
  touch();
  redirect(`/leases/${id}?created=1`);
}

const renewSchema = z.object({
  endDate: reqDate("Choose the new end date."),
  rentAmount: reqInt("Enter the new monthly rent in francs.", 1),
  gracePeriodDays: optInt("Grace days must be 0–31.", 0, 31),
  terms: optText(4000),
});

export async function renewLeaseAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("leases.manage");
  const p = renewSchema.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  let newId: string;
  try {
    const lease = await renewLease(actor, id, { ...p.data, gracePeriodDays: p.data.gracePeriodDays ?? undefined });
    newId = lease!.id;
  } catch (e) {
    return failure(e, form);
  }
  touch();
  redirect(`/leases/${newId}?renewed=1`);
}

const terminateSchema = z.object({
  date: reqDate("Choose the move-out date."),
  reason: reqText("Say why the lease is ending.", 1000),
  depositStatus: z.enum(["HELD", "REFUNDED", "PARTIALLY_REFUNDED", "FORFEITED", "NONE"], { error: "Choose what happens to the deposit." }),
});

export async function terminateLeaseAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("leases.terminate");
  const p = terminateSchema.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  try {
    await terminateLease(actor, id, p.data);
  } catch (e) {
    return failure(e, form);
  }
  touch();
  redirect(`/leases/${id}?terminated=1`);
}

const termsSchema = z.object({
  terms: optText(4000),
  occupants: reqInt("Occupants must be 1–30.", 1, 30),
  gracePeriodDays: reqInt("Grace days must be 0–31.", 0, 31),
  depositAmount: reqInt("Enter the deposit in francs (0 for none).", 0),
});

export async function updateLeaseTermsAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("leases.manage");
  const p = termsSchema.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  try {
    await updateLeaseTerms(actor, id, p.data);
  } catch (e) {
    return failure(e, form);
  }
  touch();
  redirect(`/leases/${id}?saved=1`);
}

export async function approveLeaseAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("leases.approve");
  try {
    await approveLease(actor, id);
  } catch (e) {
    return failure(e, form);
  }
  touch();
  redirect(`/leases/${id}?approved=1`);
}
