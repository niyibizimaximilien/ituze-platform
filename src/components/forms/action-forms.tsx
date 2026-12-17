"use client";

import { useActionState, useEffect } from "react";
import { toast } from "@/lib/toast";
import { initialFormState, type FormState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { FormError, TextArea } from "@/components/ui/form";

type Action = (s: FormState, f: FormData) => Promise<FormState>;

/** One-button form (Approve lease, Verify payment). */
export function ActionButton({ action, label, variant = "primary", className, icon }: { action: Action; label: string; variant?: "primary" | "secondary" | "navy" | "outline"; className?: string; icon?: React.ReactNode }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  useEffect(() => { if (state.message) toast.success(state.message); }, [state]);
  return (
    <form action={formAction} className={className}>
      <FormError message={state.error} />
      <Button variant={variant} pending={pending} icon={icon} className="w-full">{label}</Button>
    </form>
  );
}

/** Reason + button (Reject / Reverse payment). Tucked inside <details> so it takes a deliberate click. */
export function ReasonForm({ action, summary, label, placeholder, help }: { action: Action; summary: string; label: string; placeholder: string; help?: string }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  return (
    <details className="group rounded-3xl bg-lavender-100/70 px-5 py-4" open={!!state.error || !!state.fieldErrors}>
      <summary className="cursor-pointer list-none text-[15px] font-medium text-danger-600">{summary}</summary>
      <form action={formAction} className="mt-3 space-y-3">
        <FormError message={state.error} />
        {help && <p className="text-sm text-muted">{help}</p>}
        <TextArea name="reason" defaultValue={state.values?.reason} placeholder={placeholder} maxLength={500} required />
        {state.fieldErrors?.reason && <p className="px-2 text-sm text-danger-600" role="alert">{state.fieldErrors.reason}</p>}
        <Button variant="secondary" pending={pending} className="w-full border border-danger-600 text-danger-600">{label}</Button>
      </form>
    </details>
  );
}
