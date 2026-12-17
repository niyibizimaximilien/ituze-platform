"use client";

import { useActionState, useMemo, useState } from "react";
import { Building2, CalendarDays, Coins, CreditCard, DoorOpen, FileText, Hash, Home, User, Wallet } from "lucide-react";
import { initialFormState, type FormState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { Field, FormError, SelectInput, TextArea, TextInput } from "@/components/ui/form";

export type PayableLease = {
  id: string; code: string; status: string; rentAmount: number;
  tenant: { id: string; fullName: string };
  unit: { id: string; name: string };
  property: { id: string; name: string };
  schedules: { id: string; periodStart: Date; periodEnd: Date; dueDate: Date; amountDue: number; amountPaid: number }[];
};

const METHODS: [string, string][] = [["MTN_MOMO", "MTN Mobile Money"], ["AIRTEL_MONEY", "Airtel Money"], ["CASH", "Cash"], ["BANK_TRANSFER", "Bank Transfer"], ["CARD", "Card"], ["CHEQUE", "Cheque"], ["OTHER", "Other"]];
const NEEDS_REF = new Set(["MTN_MOMO", "AIRTEL_MONEY", "BANK_TRANSFER"]);
const money = new Intl.NumberFormat("en-RW");
const month = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function periodLabel(s: PayableLease["schedules"][number]) {
  const left = s.amountDue - s.amountPaid;
  const span = s.periodEnd.getTime() - s.periodStart.getTime() > 40 * 86_400_000 ? `${day.format(s.periodStart)} – ${day.format(s.periodEnd)}` : month.format(s.periodStart);
  return `${span} · RWF ${money.format(left)} ${s.amountPaid ? "left" : "due"}`;
}

/** Everything a lease owes up to today. */
function owedNow(l: PayableLease, today: string) {
  const t = new Date(`${today}T00:00:00Z`).getTime();
  return l.schedules.filter((s) => s.dueDate.getTime() <= t).reduce((n, s) => n + s.amountDue - s.amountPaid, 0);
}

/** Prefill: what is owed now, else the next period's balance (paying ahead). */
function suggest(l: PayableLease, today: string) {
  const n = owedNow(l, today) || (l.schedules[0] ? l.schedules[0].amountDue - l.schedules[0].amountPaid : 0);
  return n ? String(n) : "";
}

/**
 * Record Payment (mockup 13). Tenant → unit (their lease) → billing period;
 * the amount is prefilled with what is owed now. `compact` is the desktop
 * "Collect Rent" side panel (mockup 21): property → unit → tenant → amount.
 */
export function PaymentForm({ action, leases, today, initialLeaseId, compact, canVerify }: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
  leases: PayableLease[];
  today: string;
  initialLeaseId?: string;
  compact?: boolean;
  canVerify: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = state.values ?? {};
  const err = state.fieldErrors ?? {};
  const [key] = useState(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`));
  const first = leases.find((l) => l.id === (v.leaseId ?? initialLeaseId));
  const [tenantId, setTenantId] = useState(first?.tenant.id ?? "");
  const [propertyId, setPropertyId] = useState(first?.property.id ?? "");
  const [leaseId, setLeaseId] = useState(first?.id ?? "");
  const [amount, setAmount] = useState(v.amount ?? (first ? suggest(first, today) : ""));
  const [method, setMethod] = useState(v.method ?? "MTN_MOMO");

  const tenants = useMemo(() => [...new Map(leases.map((l) => [l.tenant.id, l.tenant])).values()], [leases]);
  const properties = useMemo(() => [...new Map(leases.map((l) => [l.property.id, l.property])).values()].sort((a, b) => a.name.localeCompare(b.name)), [leases]);
  const choices = compact ? leases.filter((l) => l.property.id === propertyId) : leases.filter((l) => l.tenant.id === tenantId);
  const lease = leases.find((l) => l.id === leaseId);

  const pickLease = (id: string) => {
    setLeaseId(id);
    const l = leases.find((x) => x.id === id);
    setAmount(l ? suggest(l, today) : "");
  };
  const pickTenant = (id: string) => {
    setTenantId(id);
    const mine = leases.filter((l) => l.tenant.id === id);
    pickLease(mine.length === 1 ? mine[0].id : "");
  };
  const pickProperty = (id: string) => {
    setPropertyId(id);
    setLeaseId("");
    setAmount("");
  };
  const owed = lease ? owedNow(lease, today) : 0;

  return (
    <form action={formAction} data-unsaved-guard className={compact ? "space-y-4" : "space-y-5 lg:rounded-[1.75rem] lg:bg-white/70 lg:p-8 lg:shadow-card"}>
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="leaseId" value={leaseId} />
      <FormError message={state.error} />
      {!compact && (
        <div className="flex items-center gap-4 rounded-3xl bg-coral-50 px-5 py-4 lg:hidden">
          <span className="inline-flex size-16 items-center justify-center rounded-2xl bg-coral-100"><Wallet className="size-9 text-coral-500" strokeWidth={1.5} /></span>
          <span><span className="block text-lg font-semibold text-navy-900">Record Tenant Payment</span><span className="block text-sm text-muted">Add a payment received from a tenant.</span></span>
        </div>
      )}

      <div className={compact ? "space-y-4" : "space-y-5 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:gap-y-5 lg:space-y-0"}>
        {compact ? (
          <>
            <Field label="Select Property">
              <SelectInput icon={Building2} value={propertyId} onChange={(e) => pickProperty(e.target.value)} aria-label="Property">
                <option value="">{properties.length ? "Choose property" : "No leases yet"}</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </SelectInput>
            </Field>
            <Field label="Select Unit" error={err.leaseId}>
              <SelectInput icon={DoorOpen} value={leaseId} onChange={(e) => pickLease(e.target.value)} invalid={!!err.leaseId} disabled={!propertyId} aria-label="Unit">
                <option value="">Choose unit</option>
                {choices.map((l) => <option key={l.id} value={l.id}>{l.unit.name}{l.status !== "ACTIVE" ? ` (${l.status.toLowerCase()})` : ""}</option>)}
              </SelectInput>
            </Field>
            <Field label="Tenant">
              <TextInput icon={User} value={lease?.tenant.fullName ?? ""} readOnly placeholder="Picked from the unit" aria-label="Tenant" />
            </Field>
          </>
        ) : (
          <>
            <Field label="Tenant" error={err.leaseId && !tenantId ? err.leaseId : undefined}>
              <SelectInput icon={User} value={tenantId} onChange={(e) => pickTenant(e.target.value)} aria-label="Tenant" invalid={!!err.leaseId && !tenantId}>
                <option value="">{tenants.length ? "Select tenant" : "No tenants with a lease"}</option>
                {tenants.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
              </SelectInput>
            </Field>
            <Field label="Unit" error={err.leaseId && tenantId ? err.leaseId : undefined}>
              <SelectInput icon={Home} value={leaseId} onChange={(e) => pickLease(e.target.value)} disabled={!tenantId} aria-label="Unit" invalid={!!err.leaseId && !!tenantId}>
                <option value="">Select unit</option>
                {choices.map((l) => <option key={l.id} value={l.id}>{l.property.name} · {l.unit.name}{l.status !== "ACTIVE" ? ` (${l.status.toLowerCase()})` : ""}</option>)}
              </SelectInput>
            </Field>
          </>
        )}

        <Field label={compact ? "Amount (RWF)" : "Amount Paid"} error={err.amount} hint={lease ? (owed ? `Owed now: RWF ${money.format(owed)}` : "Nothing due yet; this pays ahead.") : undefined}>
          <TextInput icon={Coins} name="amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 450,000" invalid={!!err.amount} required />
        </Field>
        <Field label="Payment Method" error={err.method}>
          <SelectInput icon={CreditCard} name="method" value={method} onChange={(e) => setMethod(e.target.value)} invalid={!!err.method}>
            {METHODS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </SelectInput>
        </Field>
        {method !== "CASH" && (
          <Field label="Transaction ID" error={err.transactionRef} hint={NEEDS_REF.has(method) ? "From the MoMo or bank message. Stops the same payment being recorded twice." : "Optional"}>
            <TextInput icon={Hash} name="transactionRef" defaultValue={v.transactionRef} placeholder="e.g. 6201234567" invalid={!!err.transactionRef} maxLength={80} />
          </Field>
        )}
        {compact ? (
          <input type="hidden" name="paidAt" value={today} />
        ) : (
          <>
            <Field label="Payment Date" error={err.paidAt}>
              <TextInput icon={CalendarDays} type="date" name="paidAt" defaultValue={v.paidAt ?? today} max={today} invalid={!!err.paidAt} required />
            </Field>
            <Field label="Billing Period" hint="Filled first; anything left pays the oldest unpaid periods.">
              <SelectInput icon={CalendarDays} name="scheduleId" defaultValue={v.scheduleId ?? ""} key={leaseId} disabled={!lease}>
                <option value="">{lease ? "Oldest unpaid first" : "Select unit first"}</option>
                {lease?.schedules.map((s) => <option key={s.id} value={s.id}>{periodLabel(s)}</option>)}
              </SelectInput>
            </Field>
            <Field label="Notes" className="lg:col-span-2">
              <TextArea icon={FileText} name="notes" defaultValue={v.notes} placeholder="e.g. Rent for January 2026" maxLength={1000} />
            </Field>
          </>
        )}
      </div>

      {!canVerify && <p className="px-1 text-sm text-muted">The payment is saved as Pending until a finance manager verifies it.</p>}
      <div className={compact ? "" : "lg:flex lg:justify-end"}>
        <Button size="lg" arrow={!compact} icon={compact ? <CreditCard className="size-5" /> : undefined} pending={pending} className={compact ? "" : "lg:w-auto lg:px-10"}>
          {compact ? "Collect Payment" : "Save Payment"}
        </Button>
      </div>
    </form>
  );
}
