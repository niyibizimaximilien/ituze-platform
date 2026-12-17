"use client";

import { useActionState, useState } from "react";
import { CalendarDays, Coins, ListChecks } from "lucide-react";
import { initialFormState, type FormState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { Field, FormError, SelectInput, TextArea, TextInput } from "@/components/ui/form";

const TYPES: [string, string][] = [["CALL", "Phone call"], ["VISIT", "Visit"], ["PROMISE_TO_PAY", "Promise to pay"], ["SMS", "SMS"], ["EMAIL", "Email"], ["NOTE", "Note"]];

/** Log what was done about a tenant's arrears: a call, a visit, a promise to pay... */
export function FollowUpForm({ action, leases, today }: { action: (s: FormState, f: FormData) => Promise<FormState>; leases: { id: string; label: string }[]; today: string }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = state.values ?? {};
  const err = state.fieldErrors ?? {};
  const [type, setType] = useState(v.type ?? "CALL");
  return (
    <form action={formAction} className="space-y-4">
      <FormError message={state.error} />
      <Field label="What did you do?" error={err.type}>
        <SelectInput icon={ListChecks} name="type" value={type} onChange={(e) => setType(e.target.value)}>
          {TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </SelectInput>
      </Field>
      {leases.length > 1 && (
        <Field label="Lease" error={err.leaseId}>
          <SelectInput name="leaseId" defaultValue={v.leaseId ?? leases[0].id}>{leases.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</SelectInput>
        </Field>
      )}
      {leases.length === 1 && <input type="hidden" name="leaseId" value={leases[0].id} />}
      {type === "PROMISE_TO_PAY" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount promised" error={err.promisedAmount}><TextInput icon={Coins} name="promisedAmount" inputMode="numeric" defaultValue={v.promisedAmount} placeholder="e.g. 300,000" invalid={!!err.promisedAmount} /></Field>
          <Field label="Pay by" error={err.promisedDate}><TextInput icon={CalendarDays} type="date" name="promisedDate" min={today} defaultValue={v.promisedDate} invalid={!!err.promisedDate} /></Field>
        </div>
      )}
      <Field label="Note" error={err.note}>
        <TextArea name="note" defaultValue={v.note} placeholder={type === "PROMISE_TO_PAY" ? "Optional, e.g. salary comes on the 25th" : "e.g. Spoke to her, will pay half on Friday"} maxLength={1000} />
      </Field>
      <Button pending={pending} className="w-full">Save follow-up</Button>
    </form>
  );
}
