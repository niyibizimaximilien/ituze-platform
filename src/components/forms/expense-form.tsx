"use client";

import { useActionState, useState } from "react";
import { Building2, CalendarDays, Coins, CreditCard, FileText, Home, Layers, Store, Wrench } from "lucide-react";
import { initialFormState, type FormState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { Field, FormError, SelectInput, TextArea, TextInput } from "@/components/ui/form";
import { MultiPhotoPicker } from "./photo-picker";

const METHODS: [string, string][] = [["", "Not specified"], ["BANK_TRANSFER", "Bank Transfer"], ["MTN_MOMO", "MTN Mobile Money"], ["AIRTEL_MONEY", "Airtel Money"], ["CASH", "Cash"], ["CARD", "Card"], ["CHEQUE", "Cheque"], ["OTHER", "Other"]];

export function ExpenseForm({ action, options, initial = {}, today, submitLabel, canApprove, scoped }: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
  options: { categories: { id: string; name: string }[]; properties: { id: string; name: string }[]; units: { id: string; name: string; propertyId: string }[]; repairs: { id: string; code: string; title: string; propertyId: string; unitId: string | null }[] };
  initial?: Record<string, string>;
  today: string;
  submitLabel: string;
  canApprove: boolean;
  scoped: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = { ...initial, ...state.values };
  const err = state.fieldErrors ?? {};
  const [propertyId, setPropertyId] = useState(v.propertyId ?? "");
  const units = options.units.filter((u) => u.propertyId === propertyId);
  const repairs = options.repairs.filter((r) => !propertyId || r.propertyId === propertyId);
  return (
    <form action={formAction} data-unsaved-guard className="space-y-5 lg:rounded-[1.75rem] lg:bg-white/70 lg:p-8 lg:shadow-card">
      <FormError message={state.error} />
      <div className="space-y-5 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:gap-y-5 lg:space-y-0">
        <Field label="Description" error={err.title} className="lg:col-span-2"><TextInput icon={FileText} name="title" defaultValue={v.title} placeholder="e.g. Plumbing repair, electricity bill" maxLength={160} invalid={!!err.title} required /></Field>
        <Field label="Category" error={err.categoryId}>
          <SelectInput icon={Layers} name="categoryId" defaultValue={v.categoryId ?? ""} invalid={!!err.categoryId}>
            <option value="">Select category</option>
            {options.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectInput>
        </Field>
        <Field label="Amount (RWF)" error={err.amount}><TextInput icon={Coins} name="amount" inputMode="numeric" defaultValue={v.amount} placeholder="e.g. 180,000" invalid={!!err.amount} required /></Field>
        <Field label="Property" error={err.propertyId}>
          <SelectInput icon={Building2} name="propertyId" value={propertyId} onChange={(e) => setPropertyId(e.target.value)} invalid={!!err.propertyId}>
            <option value="">{scoped ? "Select property" : "All properties (company cost)"}</option>
            {options.properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </SelectInput>
        </Field>
        <Field label="Unit" error={err.unitId}>
          <SelectInput icon={Home} name="unitId" defaultValue={v.unitId ?? ""} key={propertyId} disabled={!propertyId}>
            <option value="">{propertyId ? "Whole property" : "Select property first"}</option>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </SelectInput>
        </Field>
        <Field label="Date paid" error={err.paidAt}><TextInput icon={CalendarDays} type="date" name="paidAt" defaultValue={v.paidAt ?? today} max={today} invalid={!!err.paidAt} required /></Field>
        <Field label="Paid with" error={err.method}><SelectInput icon={CreditCard} name="method" defaultValue={v.method ?? ""}>{METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</SelectInput></Field>
        <Field label="Vendor" error={err.vendor}><TextInput icon={Store} name="vendor" defaultValue={v.vendor} placeholder="e.g. Kigali Plumbers Ltd" maxLength={120} /></Field>
        <Field label="For repair" error={err.maintenanceRequestId} hint="Optional: link a maintenance request">
          <SelectInput icon={Wrench} name="maintenanceRequestId" defaultValue={v.maintenanceRequestId ?? ""}>
            <option value="">None</option>
            {repairs.map((r) => <option key={r.id} value={r.id}>{r.code} · {r.title}</option>)}
          </SelectInput>
        </Field>
        <Field label="Notes" className="lg:col-span-2"><TextArea name="description" defaultValue={v.description} placeholder="Optional details" maxLength={2000} /></Field>
        <div><span className="mb-2 block text-[17px] font-medium text-navy-900 lg:text-sm">Receipt photo</span><MultiPhotoPicker name="receipt" max={1} label="Add receipt" error={err.receipt} /></div>
      </div>
      <p className="text-sm text-muted">{canApprove ? "You can approve expenses, so this one is approved when saved." : "This expense waits for approval before it counts in reports."}</p>
      <div className="lg:flex lg:justify-end"><Button size="lg" arrow pending={pending} className="lg:w-auto lg:px-10">{submitLabel}</Button></div>
    </form>
  );
}
