"use client";

import { useActionState, useState } from "react";
import { Building2, CalendarClock, CalendarDays, CalendarX2, Coins, FileText, Hourglass, ShieldCheck, User, Users, Wallet } from "lucide-react";
import { initialFormState, type FormState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { FormError, StackedInput, StackedSelect, TextArea } from "@/components/ui/form";

type Action = (s: FormState, f: FormData) => Promise<FormState>;
const fmt = new Intl.NumberFormat("en-RW");
const toNum = (v: string) => Number(v.replace(/[\s,]/g, ""));

const card = "lg:rounded-[1.75rem] lg:bg-white/70 lg:p-8 lg:shadow-card";

function Terms({ name = "terms", defaultValue, error }: { name?: string; defaultValue?: string; error?: string }) {
  return (
    <div>
      <label className="block rounded-3xl bg-field px-5 py-3 ring-coral-400 focus-within:ring-2">
        <span className="flex items-center gap-4">
          <FileText className="size-6 shrink-0 text-navy-700" strokeWidth={1.6} aria-hidden />
          <span className="text-[17px] font-medium text-navy-900">Lease Terms &amp; Notes</span>
        </span>
        <textarea name={name} defaultValue={defaultValue} rows={4} maxLength={4000} placeholder="e.g. 12-month lease. Tenant pays rent, water and electricity." className="mt-2 w-full resize-y bg-transparent text-[15px] text-navy-900 outline-none placeholder:text-muted" />
      </label>
      {error && <p className="mt-1.5 px-2 text-sm text-danger-600" role="alert">{error}</p>}
    </div>
  );
}

type Tenant = { id: string; fullName: string; status: string };
type Unit = { id: string; name: string; rentAmount: number; property: { name: string } };

/** New lease: tenant + vacant unit, dates, rent and deposit. */
export function LeaseForm({ action, tenants, units, initial = {}, today, canApprove }: {
  action: Action; tenants: Tenant[]; units: Unit[]; initial?: Record<string, string>; today: string; canApprove: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = { ...initial, ...state.values };
  const err = state.fieldErrors ?? {};
  const [unitId, setUnitId] = useState(v.unitId ?? "");
  const [rent, setRent] = useState(v.rentAmount ?? units.find((u) => u.id === v.unitId)?.rentAmount.toString() ?? "");
  const onUnit = (id: string) => {
    setUnitId(id);
    const u = units.find((x) => x.id === id);
    if (u) setRent(String(u.rentAmount));
  };
  return (
    <form action={formAction} data-unsaved-guard className={card}>
      <FormError message={state.error} />
      <div className="mt-2 space-y-4 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:gap-y-4 lg:space-y-0">
        <StackedSelect icon={User} label="Tenant" name="tenantId" defaultValue={v.tenantId ?? ""} error={err.tenantId} required>
          <option value="">{tenants.length ? "Select tenant" : "Add a tenant first"}</option>
          {tenants.map((t) => <option key={t.id} value={t.id}>{t.fullName}{t.status === "FORMER" ? " (former)" : ""}</option>)}
        </StackedSelect>
        <StackedSelect icon={Building2} label="Unit" name="unitId" value={unitId} onChange={(e) => onUnit(e.target.value)} error={err.unitId} required>
          <option value="">{units.length ? "Select vacant unit" : "No vacant units"}</option>
          {units.map((u) => <option key={u.id} value={u.id}>{u.property.name} · {u.name}</option>)}
        </StackedSelect>
        <StackedInput icon={CalendarDays} label="Lease Start Date" name="startDate" type="date" defaultValue={v.startDate ?? today} error={err.startDate} required />
        <div>
          <StackedInput icon={CalendarX2} label="Lease End Date" name="endDate" type="date" defaultValue={v.endDate} error={err.endDate} />
          <p className="mt-1 px-2 text-xs text-muted">Leave empty for a 12-month lease.</p>
        </div>
        <StackedInput icon={Coins} label="Monthly Rent (RWF)" name="rentAmount" inputMode="numeric" value={rent} onChange={(e) => setRent(e.target.value)} placeholder="e.g. 450,000" error={err.rentAmount} required />
        <StackedInput icon={ShieldCheck} label="Security Deposit (RWF)" name="depositAmount" inputMode="numeric" defaultValue={v.depositAmount} placeholder="Optional" error={err.depositAmount} />
        <StackedSelect icon={CalendarClock} label="Rent Paid" name="paymentFrequency" defaultValue={v.paymentFrequency ?? "MONTHLY"} error={err.paymentFrequency}>
          <option value="MONTHLY">Every month</option>
          <option value="QUARTERLY">Every 3 months</option>
          <option value="SEMI_ANNUAL">Every 6 months</option>
          <option value="ANNUAL">Every year</option>
        </StackedSelect>
        <StackedInput icon={Hourglass} label="Grace Days" name="gracePeriodDays" inputMode="numeric" defaultValue={v.gracePeriodDays ?? "5"} error={err.gracePeriodDays} />
        <StackedInput icon={Users} label="Occupants" name="occupants" inputMode="numeric" defaultValue={v.occupants ?? "1"} error={err.occupants} />
        <div className="lg:col-span-2"><Terms defaultValue={v.terms} error={err.terms} /></div>
      </div>
      {unitId && rent && toNum(rent) > 0 && (
        <p className="mt-4 px-2 text-sm text-muted">
          Rent of {fmt.format(toNum(rent))} RWF a month is scheduled from the start date, due on the same day each period.
          {canApprove ? " The lease starts as Active." : " The lease waits for a manager's approval; the unit is held as Reserved."}
        </p>
      )}
      <div className="mt-8 lg:flex lg:justify-end">
        <Button size="lg" arrow pending={pending} className="lg:w-auto lg:px-10">Create Lease</Button>
      </div>
    </form>
  );
}

/** Renew: new end date and rent; the new lease follows on the day after this one ends. */
export function RenewForm({ action, initial, startsOn }: { action: Action; initial: Record<string, string>; startsOn: string }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = { ...initial, ...state.values };
  const err = state.fieldErrors ?? {};
  return (
    <form action={formAction} data-unsaved-guard className={card}>
      <FormError message={state.error} />
      <p className="mb-4 rounded-3xl bg-lavender-100/70 px-5 py-4 text-[15px] text-navy-900">The new lease starts on <b>{startsOn}</b>, the day after the current one ends. Payment history stays on the current lease.</p>
      <div className="space-y-4 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:gap-y-4 lg:space-y-0">
        <StackedInput icon={CalendarX2} label="New End Date" name="endDate" type="date" defaultValue={v.endDate} error={err.endDate} required />
        <StackedInput icon={Coins} label="Monthly Rent (RWF)" name="rentAmount" inputMode="numeric" defaultValue={v.rentAmount} error={err.rentAmount} required />
        <StackedInput icon={Hourglass} label="Grace Days" name="gracePeriodDays" inputMode="numeric" defaultValue={v.gracePeriodDays} error={err.gracePeriodDays} />
        <div className="lg:col-span-2"><Terms defaultValue={v.terms} error={err.terms} /></div>
      </div>
      <div className="mt-8 lg:flex lg:justify-end">
        <Button size="lg" arrow pending={pending} className="lg:w-auto lg:px-10">Renew Lease</Button>
      </div>
    </form>
  );
}

/** Edit terms, occupants, grace days and deposit on a running lease. */
export function LeaseTermsForm({ action, initial }: { action: Action; initial: Record<string, string> }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = { ...initial, ...state.values };
  const err = state.fieldErrors ?? {};
  return (
    <form action={formAction} data-unsaved-guard className={card}>
      <FormError message={state.error} />
      <div className="mt-2 space-y-4 lg:grid lg:grid-cols-3 lg:gap-x-8 lg:gap-y-4 lg:space-y-0">
        <StackedInput icon={ShieldCheck} label="Security Deposit (RWF)" name="depositAmount" inputMode="numeric" defaultValue={v.depositAmount} error={err.depositAmount} />
        <StackedInput icon={Hourglass} label="Grace Days" name="gracePeriodDays" inputMode="numeric" defaultValue={v.gracePeriodDays} error={err.gracePeriodDays} />
        <StackedInput icon={Users} label="Occupants" name="occupants" inputMode="numeric" defaultValue={v.occupants} error={err.occupants} />
        <div className="lg:col-span-3"><Terms defaultValue={v.terms} error={err.terms} /></div>
      </div>
      <p className="mt-4 px-2 text-sm text-muted">Rent and dates can&apos;t change on a running lease. To change them, renew or terminate it.</p>
      <div className="mt-8 lg:flex lg:justify-end">
        <Button size="lg" pending={pending} className="lg:w-auto lg:px-10">Save Changes</Button>
      </div>
    </form>
  );
}

/** End a lease early. */
export function TerminateForm({ action, today, hasDeposit }: { action: Action; today: string; hasDeposit: boolean }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = state.values ?? {};
  const err = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="space-y-4">
      <FormError message={state.error} />
      <StackedInput icon={CalendarX2} label="Move-out Date" name="date" type="date" defaultValue={v.date ?? today} error={err.date} required />
      <div>
        <TextArea name="reason" defaultValue={v.reason} placeholder="Reason, e.g. tenant relocating for work" maxLength={1000} required />
        {err.reason && <p className="mt-1.5 px-2 text-sm text-danger-600" role="alert">{err.reason}</p>}
      </div>
      {hasDeposit ? (
        <StackedSelect icon={Wallet} label="Deposit" name="depositStatus" defaultValue={v.depositStatus ?? "HELD"} error={err.depositStatus}>
          <option value="HELD">Still held</option>
          <option value="REFUNDED">Refunded in full</option>
          <option value="PARTIALLY_REFUNDED">Partly refunded</option>
          <option value="FORFEITED">Kept (forfeited)</option>
        </StackedSelect>
      ) : <input type="hidden" name="depositStatus" value="NONE" />}
      <p className="px-2 text-sm text-muted">Rent already owed stays owed. Unpaid rent for periods after the move-out date is cancelled, and the unit becomes vacant.</p>
      <Button variant="secondary" pending={pending} className="w-full border border-danger-600 text-danger-600">Terminate Lease</Button>
    </form>
  );
}
