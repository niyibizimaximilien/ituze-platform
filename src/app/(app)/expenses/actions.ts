"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import { requireActor } from "@/server/auth/current";
import { echo, failure, formObject, optText, reqDate, reqInt, reqText, zodFieldErrors } from "@/server/action-helpers";
import { createExpense, decideExpense, updateExpense } from "@/server/services/expenses";
import { PAYMENT_METHODS } from "@/server/services/payments";
import { deleteStoredFile, saveImages } from "@/server/storage";

const schema = z.object({
  title: reqText("Describe the expense.", 160),
  categoryId: z.string({ error: "Choose a category." }).min(1, "Choose a category."),
  amount: reqInt("Enter the amount in francs.", 1),
  paidAt: reqDate("Choose the date it was paid."),
  propertyId: optText(40),
  unitId: optText(40),
  maintenanceRequestId: optText(40),
  method: z.preprocess((v) => (v === "" ? null : v), z.enum(PAYMENT_METHODS).nullable().optional()),
  vendor: optText(120),
  description: optText(2000),
});

function touch(id?: string) {
  for (const p of ["/expenses", "/dashboard", "/reports"]) revalidatePath(p);
  if (id) revalidatePath(`/expenses/${id}`);
}

async function save(form: FormData, run: (data: z.infer<typeof schema>, receipt: Awaited<ReturnType<typeof saveImages>>[number] | null) => Promise<{ id: string }>, orgId: string) {
  const p = schema.safeParse(formObject(form));
  if (!p.success) return { state: { fieldErrors: zodFieldErrors(p.error), values: echo(form) } as FormState };
  let saved: Awaited<ReturnType<typeof saveImages>> = [];
  try {
    saved = await saveImages(orgId, "expenses", form.getAll("receipt"), 1, "receipt");
    const e = await run(p.data, saved[0] ?? null);
    return { id: e.id };
  } catch (e) {
    await Promise.all(saved.map((s) => deleteStoredFile(s.url)));
    return { state: failure(e, form) };
  }
}

export async function createExpenseAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("expenses.record");
  const r = await save(form, (d, receipt) => createExpense(actor, d, receipt), actor.organizationId);
  if (!r.id) return r.state!;
  touch();
  redirect(`/expenses/${r.id}?created=1`);
}

export async function updateExpenseAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("expenses.record");
  const r = await save(form, (d, receipt) => updateExpense(actor, id, d, receipt), actor.organizationId);
  if (!r.id) return r.state!;
  touch(id);
  redirect(`/expenses/${id}?saved=1`);
}

export async function approveExpenseAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("expenses.approve");
  try { await decideExpense(actor, id, "APPROVED"); } catch (e) { return failure(e, form); }
  touch(id);
  redirect(`/expenses/${id}?approved=1`);
}

const reason = z.object({ reason: reqText("Give a reason.", 500) });

export async function rejectExpenseAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("expenses.approve");
  const p = reason.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  try { await decideExpense(actor, id, "REJECTED", p.data.reason); } catch (e) { return failure(e, form); }
  touch(id);
  redirect(`/expenses/${id}?rejected=1`);
}

export async function voidExpenseAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor("expenses.approve");
  const p = reason.safeParse(formObject(form));
  if (!p.success) return { fieldErrors: zodFieldErrors(p.error), values: echo(form) };
  try { await decideExpense(actor, id, "VOID", p.data.reason); } catch (e) { return failure(e, form); }
  touch(id);
  redirect(`/expenses/${id}?voided=1`);
}
