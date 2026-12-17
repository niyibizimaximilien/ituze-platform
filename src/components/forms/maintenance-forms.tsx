"use client";

import { useActionState, useState } from "react";
import { Building2, Coins, Flag, Home, Layers, Store, User, Wrench } from "lucide-react";
import { initialFormState, type FormState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { Field, FormError, SelectInput, TextArea, TextInput } from "@/components/ui/form";
import { MultiPhotoPicker } from "./photo-picker";

type Action = (s: FormState, f: FormData) => Promise<FormState>;
const CATS: [string, string][] = [["plumbing", "Plumbing"], ["electrical", "Electrical"], ["hvac", "Air conditioning"], ["locks", "Doors & locks"], ["appliance", "Appliance"], ["structural", "Walls, roof & floors"], ["cleaning", "Cleaning"], ["pest", "Pest control"], ["painting", "Painting"], ["other", "Other"]];

/** New repair request: where, what, how urgent, photos. */
export function RequestForm({ action, properties, units, initial = {} }: {
  action: Action;
  properties: { id: string; name: string }[];
  units: { id: string; name: string; propertyId: string; tenant: { fullName: string } | null }[];
  initial?: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = { ...initial, ...state.values };
  const err = state.fieldErrors ?? {};
  const [propertyId, setPropertyId] = useState(v.propertyId ?? (properties.length === 1 ? properties[0].id : ""));
  const [unitId, setUnitId] = useState(v.unitId ?? "");
  const choices = units.filter((u) => u.propertyId === propertyId);
  const tenant = units.find((u) => u.id === unitId)?.tenant;
  return (
    <form action={formAction} data-unsaved-guard className="space-y-5 lg:rounded-[1.75rem] lg:bg-white/70 lg:p-8 lg:shadow-card">
      <FormError message={state.error} />
      <div className="space-y-5 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:gap-y-5 lg:space-y-0">
        <Field label="Property" error={err.propertyId}>
          <SelectInput icon={Building2} name="propertyId" value={propertyId} onChange={(e) => { setPropertyId(e.target.value); setUnitId(""); }} invalid={!!err.propertyId}>
            <option value="">Select property</option>
            {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </SelectInput>
        </Field>
        <Field label="Unit" error={err.unitId} hint={tenant ? `Tenant: ${tenant.fullName}` : propertyId ? "Leave empty for shared areas" : undefined}>
          <SelectInput icon={Home} name="unitId" value={unitId} onChange={(e) => setUnitId(e.target.value)} disabled={!propertyId}>
            <option value="">{propertyId ? "Common area / whole building" : "Select property first"}</option>
            {choices.map((u) => <option key={u.id} value={u.id}>{u.name}{u.tenant ? ` · ${u.tenant.fullName}` : ""}</option>)}
          </SelectInput>
        </Field>
        <Field label="Issue" error={err.title} className="lg:col-span-2">
          <TextInput icon={Wrench} name="title" defaultValue={v.title} placeholder="e.g. Water leak in bathroom" maxLength={120} invalid={!!err.title} required />
        </Field>
        <Field label="Category" error={err.category}>
          <SelectInput icon={Layers} name="category" defaultValue={v.category ?? "plumbing"}>{CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</SelectInput>
        </Field>
        <Field label="Priority" error={err.priority}>
          <SelectInput icon={Flag} name="priority" defaultValue={v.priority ?? "MEDIUM"}>
            <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option><option value="URGENT">Urgent (safety, no water or power)</option>
          </SelectInput>
        </Field>
        <Field label="Description" error={err.description} className="lg:col-span-2">
          <TextArea name="description" defaultValue={v.description} placeholder="What's wrong, where exactly, since when" maxLength={2000} />
        </Field>
        <Field label="Estimated cost (RWF)" error={err.estimatedCost} hint="Optional">
          <TextInput icon={Coins} name="estimatedCost" inputMode="numeric" defaultValue={v.estimatedCost} placeholder="e.g. 50,000" invalid={!!err.estimatedCost} />
        </Field>
        <div>
          <span className="mb-2 block text-[17px] font-medium text-navy-900 lg:text-sm">Photos</span>
          <MultiPhotoPicker max={4} error={err.photos} />
        </div>
      </div>
      <div className="lg:flex lg:justify-end">
        <Button size="lg" arrow pending={pending} className="lg:w-auto lg:px-10">Submit Request</Button>
      </div>
    </form>
  );
}

/** Assign or reassign a technician. */
export function AssignForm({ action, technicians, current }: { action: Action; technicians: { id: string; name: string; title: string | null; openJobs: number }[]; current?: string | null }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const err = state.fieldErrors ?? {};
  if (!technicians.length) return <p className="text-sm text-muted">No staff have a role that can work on repairs. Add one in Team &amp; Roles.</p>;
  return (
    <form action={formAction} className="space-y-3">
      <FormError message={state.error} />
      <Field label="Technician" error={err.membershipId}>
        <SelectInput icon={User} name="membershipId" defaultValue={state.values?.membershipId ?? current ?? ""}>
          <option value="">Choose technician</option>
          {technicians.map((t) => <option key={t.id} value={t.id}>{t.name}{t.title ? ` · ${t.title}` : ""} ({t.openJobs} open {t.openJobs === 1 ? "job" : "jobs"})</option>)}
        </SelectInput>
      </Field>
      <TextArea name="note" defaultValue={state.values?.note} placeholder="Note for the technician (optional)" maxLength={500} />
      <Button variant="secondary" pending={pending} className="w-full" icon={<User className="size-4" />}>{current ? "Reassign Technician" : "Assign Technician"}</Button>
    </form>
  );
}

const LABEL: Record<string, string> = { APPROVED: "Approve", IN_PROGRESS: "Start work / In progress", COMPLETED: "Mark completed", REJECTED: "Reject", SUBMITTED: "Reopen request" };

/** Update Status: the next allowed statuses only; completing asks for the cost. */
export function StatusForm({ action, options, canBook }: { action: Action; options: string[]; canBook: boolean }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = state.values ?? {};
  const err = state.fieldErrors ?? {};
  const [to, setTo] = useState(v.to ?? options[0] ?? "");
  const [book, setBook] = useState(v.recordExpense ? v.recordExpense === "on" : true);
  if (!options.length) return null;
  return (
    <form action={formAction} className="space-y-3">
      <FormError message={state.error} />
      <Field label="New status" error={err.to}>
        <SelectInput icon={Layers} name="to" value={to} onChange={(e) => setTo(e.target.value)}>
          {options.map((o) => <option key={o} value={o}>{LABEL[o] ?? o}</option>)}
        </SelectInput>
      </Field>
      {to === "COMPLETED" && (
        <>
          <Field label="Final cost (RWF)" error={err.actualCost}><TextInput icon={Coins} name="actualCost" inputMode="numeric" defaultValue={v.actualCost} placeholder="0 if nothing was spent" invalid={!!err.actualCost} required /></Field>
          {canBook && (
            <>
              <label className="flex items-center gap-3 rounded-2xl bg-lavender-100/70 px-4 py-3 text-sm text-navy-900">
                <input type="checkbox" name="recordExpense" checked={book} onChange={(e) => setBook(e.target.checked)} className="size-4 accent-coral-500" />
                Record the cost as a Repairs &amp; Maintenance expense
              </label>
              {book && <Field label="Paid to (vendor)"><TextInput icon={Store} name="vendor" defaultValue={v.vendor} placeholder="Optional, e.g. Kigali Plumbers Ltd" maxLength={120} /></Field>}
            </>
          )}
        </>
      )}
      {to === "REJECTED" ? (
        <div><TextArea name="rejectedReason" defaultValue={v.rejectedReason} placeholder="Why is it rejected?" maxLength={500} />{err.rejectedReason && <p className="mt-1 px-2 text-sm text-danger-600" role="alert">{err.rejectedReason}</p>}</div>
      ) : (
        <TextArea name="note" defaultValue={v.note} placeholder="Note (optional), e.g. parts ordered" maxLength={1000} />
      )}
      <Button size="lg" arrow pending={pending}>Update Status</Button>
    </form>
  );
}

export function AddPhotosForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  return (
    <form action={formAction} className="space-y-3">
      <FormError message={state.error} />
      <MultiPhotoPicker max={4} error={state.fieldErrors?.photos} />
      <Button variant="secondary" size="sm" pending={pending}>Upload photos</Button>
    </form>
  );
}
