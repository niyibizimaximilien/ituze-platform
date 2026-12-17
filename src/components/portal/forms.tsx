"use client";

import { useActionState, useState } from "react";
import { AlignLeft, CalendarDays, FileText, Hash, Home, Wallet } from "lucide-react";
import { initialFormState, type FormState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { Field, FormError, SelectInput, TextArea, TextInput } from "@/components/ui/form";
import { MultiPhotoPicker } from "@/components/forms/photo-picker";
import { cn } from "@/lib/cn";
import { formatRWF } from "@/lib/format";

type Action = (s: FormState, f: FormData) => Promise<FormState>;

const METHODS = [
  { value: "MTN_MOMO", label: "MTN MoMo", tile: "bg-[#ffcc00] text-navy-900" },
  { value: "AIRTEL_MONEY", label: "Airtel Money", tile: "bg-[#e40000] text-white" },
  { value: "BANK_TRANSFER", label: "Bank", tile: "bg-navy-900 text-white" },
] as const;

type PayLease = { id: string; code: string; unit: string; property: string; owedNow: number; leaseRemaining: number; next: { balance: number } | null };

function todayKigali() {
  return new Date(Date.now() + 2 * 3600_000).toISOString().slice(0, 10);
}

/** "I paid": the tenant reports a MoMo or bank payment for the manager to confirm. */
export function PayForm({ action, leases, hasMomo }: { action: Action; leases: PayLease[]; hasMomo: boolean }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  const [key] = useState(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`));
  const [leaseId, setLeaseId] = useState(v.leaseId ?? leases[0]?.id ?? "");
  const lease = leases.find((l) => l.id === leaseId) ?? leases[0];
  const suggested = lease ? (lease.owedNow || lease.next?.balance || 0) : 0;
  const [method, setMethod] = useState(v.method ?? (hasMomo ? "MTN_MOMO" : "BANK_TRANSFER"));

  return (
    <form action={formAction} data-unsaved-guard className="space-y-5" noValidate>
      <FormError message={state.error} />
      <input type="hidden" name="idempotencyKey" value={key} />
      {leases.length > 1 ? (
        <Field label="Paying for" error={e.leaseId}>
          <SelectInput icon={Home} name="leaseId" value={leaseId} onChange={(ev) => setLeaseId(ev.target.value)} invalid={!!e.leaseId}>
            {leases.map((l) => <option key={l.id} value={l.id}>{l.unit} · {l.property} ({l.code})</option>)}
          </SelectInput>
        </Field>
      ) : (
        <input type="hidden" name="leaseId" value={lease?.id ?? ""} />
      )}

      <fieldset>
        <legend className="mb-2 px-1 text-sm font-medium text-navy-900">How did you pay?</legend>
        <div className="grid grid-cols-3 gap-2">
          {METHODS.map((m) => (
            <label key={m.value} className={cn("flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 bg-white p-3 text-center text-sm transition", method === m.value ? "border-coral-500 shadow-card" : "border-transparent hover:border-lavender-300")}>
              <input type="radio" name="method" value={m.value} checked={method === m.value} onChange={() => setMethod(m.value)} className="sr-only" />
              <span className={cn("inline-flex size-10 items-center justify-center rounded-xl text-xs font-bold", m.tile)}>{m.value === "BANK_TRANSFER" ? <Wallet className="size-5" /> : m.label.split(" ")[0]}</span>
              <span className="font-medium text-navy-900">{m.label}</span>
            </label>
          ))}
        </div>
        {e.method && <p className="mt-1.5 px-2 text-sm text-danger-600" role="alert">{e.method}</p>}
      </fieldset>

      <Field label="Amount sent (RWF)" error={e.amount} hint={lease ? (lease.owedNow ? `Due now: ${formatRWF(lease.owedNow)}` : lease.next ? `Next rent: ${formatRWF(lease.next.balance)}` : undefined) : undefined}>
        <TextInput key={leaseId} icon={Wallet} name="amount" inputMode="numeric" placeholder="e.g. 450,000" defaultValue={v.amount ?? (suggested ? String(suggested) : "")} invalid={!!e.amount} />
      </Field>
      <Field label="Transaction ID" error={e.transactionRef} hint="From the SMS your MoMo or bank sent you, e.g. 6201234567.">
        <TextInput icon={Hash} name="transactionRef" autoComplete="off" placeholder="Transaction ID" defaultValue={v.transactionRef} invalid={!!e.transactionRef} />
      </Field>
      <Field label="Date paid" error={e.paidAt}>
        <TextInput icon={CalendarDays} type="date" name="paidAt" max={todayKigali()} defaultValue={v.paidAt ?? todayKigali()} invalid={!!e.paidAt} />
      </Field>
      <Field label="Screenshot of the payment (optional)" error={e.proof}>
        <MultiPhotoPicker name="proof" max={1} label="Add" error={e.proof} />
      </Field>
      <Field label="Note for your manager (optional)" error={e.notes}>
        <TextArea icon={AlignLeft} name="notes" rows={2} maxLength={500} placeholder="e.g. December rent" defaultValue={v.notes} />
      </Field>
      <Button size="lg" arrow pending={pending} className="w-full">{pending ? "Sending..." : "Send Payment Details"}</Button>
      <p className="text-center text-xs text-muted">Your manager checks the payment arrived, then your receipt is issued here.</p>
    </form>
  );
}

const CATEGORY_OPTIONS: [string, string][] = [
  ["plumbing", "Water & plumbing"], ["electrical", "Electricity & lights"], ["locks", "Doors & locks"], ["appliance", "Appliance"],
  ["structural", "Walls, roof & floors"], ["hvac", "Air conditioning"], ["pest", "Pests"], ["painting", "Painting"], ["cleaning", "Cleaning"], ["other", "Something else"],
];
const URGENCY: [string, string, string][] = [
  ["LOW", "Can wait", "A small thing"], ["MEDIUM", "Soon", "Fix this week"], ["HIGH", "Urgent", "Fix in a day or two"], ["URGENT", "Emergency", "Danger, flooding, no power"],
];

export function RepairForm({ action, units }: { action: Action; units: { id: string; name: string; property: string }[] }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  const [priority, setPriority] = useState(v.priority ?? "MEDIUM");
  return (
    <form action={formAction} data-unsaved-guard className="space-y-5" noValidate>
      <FormError message={state.error} />
      {units.length > 1 ? (
        <Field label="Where" error={e.unitId}>
          <SelectInput icon={Home} name="unitId" defaultValue={v.unitId ?? units[0].id} invalid={!!e.unitId}>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.property}</option>)}
          </SelectInput>
        </Field>
      ) : (
        <input type="hidden" name="unitId" value={units[0]?.id ?? ""} />
      )}
      <Field label="What is wrong?" error={e.title}>
        <TextInput icon={FileText} name="title" maxLength={120} placeholder="e.g. Kitchen sink is leaking" defaultValue={v.title} invalid={!!e.title} />
      </Field>
      <Field label="Kind of problem" error={e.category}>
        <SelectInput icon={FileText} name="category" defaultValue={v.category ?? "plumbing"} invalid={!!e.category}>
          {CATEGORY_OPTIONS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </SelectInput>
      </Field>
      <fieldset>
        <legend className="mb-2 px-1 text-sm font-medium text-navy-900">How urgent?</legend>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {URGENCY.map(([k, label, hint]) => (
            <label key={k} className={cn("cursor-pointer rounded-2xl border-2 bg-white p-3 text-sm transition", priority === k ? (k === "URGENT" ? "border-danger-600" : "border-coral-500") + " shadow-card" : "border-transparent hover:border-lavender-300")}>
              <input type="radio" name="priority" value={k} checked={priority === k} onChange={() => setPriority(k)} className="sr-only" />
              <span className={cn("block font-semibold", k === "URGENT" ? "text-danger-600" : "text-navy-900")}>{label}</span>
              <span className="block text-xs text-muted">{hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Details (optional)" error={e.description}>
        <TextArea icon={AlignLeft} name="description" rows={3} maxLength={2000} placeholder="When did it start? Where exactly? Anything the technician should know (e.g. best time to come)." defaultValue={v.description} />
      </Field>
      <Field label="Photos (optional, up to 5)" error={e.photos}>
        <MultiPhotoPicker max={5} error={e.photos} />
      </Field>
      <Button size="lg" arrow pending={pending} className="w-full">{pending ? "Sending..." : "Send Repair Request"}</Button>
    </form>
  );
}
