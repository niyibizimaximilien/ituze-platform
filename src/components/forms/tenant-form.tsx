"use client";

import { useActionState, useState } from "react";
import { Briefcase, Building2, CalendarDays, CalendarX2, Coins, IdCard, Mail, NotebookPen, Phone, ShieldCheck, User, Wallet } from "lucide-react";
import { initialFormState, type FormState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { FormError, StackedInput, StackedSelect } from "@/components/ui/form";
import { AvatarPhotoPicker } from "./photo-picker";

type Unit = { id: string; name: string; rentAmount: number; property: { name: string } };
type Values = Partial<Record<"fullName" | "phone" | "email" | "nationalIdNumber" | "occupation" | "emergencyContactName" | "emergencyContactPhone" | "notes" | "unitId" | "moveInDate" | "rentAmount" | "leaseEndDate" | "depositAmount", string>>;

const fmt = new Intl.NumberFormat("en-RW");

/**
 * Add Tenant (mockup 1) / Edit Tenant. With a unit chosen, saving also starts
 * the lease: rent is prefilled from the unit and can be changed.
 */
export function TenantForm({
  action, units, initial = {}, photoUrl, submitLabel, mode, canLease, today,
}: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
  units?: Unit[];
  initial?: Values;
  photoUrl?: string | null;
  submitLabel: string;
  mode: "create" | "edit";
  canLease?: boolean;
  today: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = { ...initial, ...state.values } as Values;
  const err = state.fieldErrors ?? {};
  const [unitId, setUnitId] = useState(v.unitId ?? "");
  const [rent, setRent] = useState(v.rentAmount ?? (units?.find((u) => u.id === v.unitId)?.rentAmount.toString() ?? ""));
  const onUnit = (id: string) => {
    setUnitId(id);
    const u = units?.find((x) => x.id === id);
    if (u) setRent(String(u.rentAmount));
  };
  const showTenancy = mode === "create" && canLease && units;

  return (
    <form action={formAction} data-unsaved-guard className="lg:rounded-[1.75rem] lg:bg-white/70 lg:p-8 lg:shadow-card">
      <div className="lg:grid lg:grid-cols-[220px_1fr] lg:gap-10">
        <div className="lg:pt-2">
          <AvatarPhotoPicker current={photoUrl} error={err.photo} />
          <p className="mt-4 hidden text-center text-xs text-muted lg:block">JPG, PNG or WebP, up to 5 MB.</p>
        </div>
        <div className={showTenancy ? "mt-8 space-y-4 lg:mt-0 lg:grid lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-x-8 lg:gap-y-4 lg:space-y-0" : "mt-8 space-y-4 lg:mt-0"}>
          <div className="space-y-4 lg:col-start-1 lg:row-start-1">
            <h2 className="hidden text-lg font-semibold text-navy-900 lg:block">Tenant details</h2>
            <FormError message={state.error} />
            <StackedInput icon={User} label="Full Name" name="fullName" defaultValue={v.fullName} placeholder="Enter tenant's full name" error={err.fullName} required maxLength={120} autoComplete="name" />
            <StackedInput icon={Phone} label="Phone Number" name="phone" type="tel" defaultValue={v.phone} placeholder="Enter phone number" error={err.phone} required autoComplete="tel" />
            <StackedInput icon={IdCard} label="National ID" name="nationalIdNumber" defaultValue={v.nationalIdNumber} placeholder="Enter national ID number" error={err.nationalIdNumber} inputMode="numeric" maxLength={30} />
          </div>

          {showTenancy && (
            <div className="space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
              <h2 className="hidden text-lg font-semibold text-navy-900 lg:block">Tenancy</h2>
              <StackedSelect icon={Building2} label="Assigned Unit" name="unitId" value={unitId} onChange={(e) => onUnit(e.target.value)} error={err.unitId}>
                <option value="">{units.length ? "Select unit" : "No vacant units"}</option>
                {units.map((u) => <option key={u.id} value={u.id}>{u.property.name} · {u.name}</option>)}
              </StackedSelect>
              <StackedInput icon={CalendarDays} label="Move-in Date" name="moveInDate" type="date" defaultValue={v.moveInDate ?? today} error={err.moveInDate} />
              <StackedInput icon={Coins} label="Monthly Rent" name="rentAmount" inputMode="numeric" value={rent} onChange={(e) => setRent(e.target.value)} placeholder="Enter monthly rent (e.g. 500,000)" error={err.rentAmount} />
              {unitId ? (
                <>
                  <StackedInput icon={CalendarX2} label="Lease End Date" name="leaseEndDate" type="date" defaultValue={v.leaseEndDate} error={err.leaseEndDate} />
                  <p className="-mt-2 px-2 text-xs text-muted">Leave empty for a 12-month lease.</p>
                  <StackedInput icon={Wallet} label="Deposit Received" name="depositAmount" inputMode="numeric" defaultValue={v.depositAmount} placeholder="Optional, e.g. 500,000" error={err.depositAmount} />
                  {rent && Number(rent.replace(/[\s,]/g, "")) > 0 && <p className="px-2 text-sm text-muted">Rent schedule: {fmt.format(Number(rent.replace(/[\s,]/g, "")))} RWF due every month from the move-in date.</p>}
                </>
              ) : (
                <p className="rounded-3xl bg-lavender-100/70 px-5 py-4 text-sm text-muted">Pick a unit to start the lease now. Without a unit, the tenant is saved as a prospect.</p>
              )}
            </div>
          )}
            <details className="group lg:col-start-1 lg:row-start-2" open={mode === "edit" || !!(v.email || v.occupation || v.emergencyContactName || v.notes)}>
              <summary className="cursor-pointer list-none px-2 text-[15px] font-medium text-coral-600">
                <span className="group-open:hidden">+ Email, work, emergency contact and notes</span>
                <span className="hidden group-open:inline">More details</span>
              </summary>
              <div className="mt-4 space-y-4">
                <StackedInput icon={Mail} label="Email" name="email" type="email" defaultValue={v.email} placeholder="Optional" error={err.email} />
                <StackedInput icon={Briefcase} label="Occupation / Employer" name="occupation" defaultValue={v.occupation} placeholder="Optional" error={err.occupation} />
                <StackedInput icon={ShieldCheck} label="Emergency Contact" name="emergencyContactName" defaultValue={v.emergencyContactName} placeholder="Name" error={err.emergencyContactName} />
                <StackedInput icon={Phone} label="Emergency Contact Phone" name="emergencyContactPhone" type="tel" defaultValue={v.emergencyContactPhone} placeholder="Phone" error={err.emergencyContactPhone} />
                <StackedInput icon={NotebookPen} label="Notes" name="notes" defaultValue={v.notes} placeholder="e.g. Pays on time. Renewal talk in July." error={err.notes} />
              </div>
            </details>
        </div>
      </div>
      <div className="mt-8 lg:flex lg:justify-end">
        <Button size="lg" arrow pending={pending} className="lg:w-auto lg:px-10">{submitLabel}</Button>
      </div>
    </form>
  );
}
