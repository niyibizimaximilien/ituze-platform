"use client";

import { useActionState, useId } from "react";
import { Ban, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormError, TextArea } from "@/components/ui/form";
import { initialFormState, type FormState } from "@/lib/action-state";

type Action = (s: FormState, f: FormData) => Promise<FormState>;

/** Suspend with a written reason. Opens on a deliberate click; the reason is required. */
export function SuspendForm({ action, label, consequence }: { action: Action; label: string; consequence: string }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const id = useId();
  return (
    <details className="group rounded-3xl border border-danger-600/20 bg-danger-50/60 px-5 py-4" open={!!state.error || !!state.fieldErrors}>
      <summary className="flex cursor-pointer list-none items-center gap-2 text-[15px] font-semibold text-danger-600">
        <Ban className="size-4" /> {label}
      </summary>
      <form action={formAction} className="mt-3 space-y-3">
        <FormError message={state.error} />
        <p className="text-sm text-navy-700">{consequence}</p>
        <label className="block text-sm font-medium text-navy-900" htmlFor={id}>Reason (kept in the audit log, not shown to them)</label>
        <TextArea id={id} name="reason" defaultValue={state.values?.reason} placeholder="e.g. Subscription unpaid for 3 months despite reminders" maxLength={500} required />
        {state.fieldErrors?.reason && <p className="px-2 text-sm text-danger-600" role="alert">{state.fieldErrors.reason}</p>}
        <Button pending={pending} className="w-full bg-danger-600 shadow-none hover:bg-danger-600/90">{pending ? "Suspending..." : label}</Button>
      </form>
    </details>
  );
}

export function ReactivateForm({ action, label, consequence }: { action: Action; label: string; consequence: string }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const id = useId();
  return (
    <form action={formAction} className="space-y-3 rounded-3xl bg-success-50/70 px-5 py-4">
      <FormError message={state.error} />
      <p className="text-sm text-navy-700">{consequence}</p>
      <label className="block text-sm font-medium text-navy-900" htmlFor={id}>Note (optional)</label>
      <TextArea id={id} name="reason" defaultValue={state.values?.reason} placeholder="e.g. Agreement renewed and balance settled" maxLength={500} />
      {state.fieldErrors?.reason && <p className="px-2 text-sm text-danger-600" role="alert">{state.fieldErrors.reason}</p>}
      <Button variant="navy" pending={pending} icon={<RotateCcw className="size-4" />} className="w-full">{pending ? "Reactivating..." : label}</Button>
    </form>
  );
}
