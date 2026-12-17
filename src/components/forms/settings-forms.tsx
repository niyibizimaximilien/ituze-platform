"use client";

import { useActionState, useEffect } from "react";
import { toast } from "@/lib/toast";
import { Building2, Hourglass, KeyRound, Landmark, Mail, MapPin, Phone, Smartphone, Store, User } from "lucide-react";
import { initialFormState, type FormState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { Field, FormError, TextArea, TextInput } from "@/components/ui/form";
import { PasswordInput } from "@/components/ui/password-input";
import { AvatarPhotoPicker } from "./photo-picker";

type Action = (s: FormState, f: FormData) => Promise<FormState>;

/** Inline confirmation plus a toast, because a long settings page may have scrolled it out of view. */
function Saved({ state }: { state: FormState }) {
  const message = state.message;
  useEffect(() => { if (state.message) toast.success(state.message); }, [state]);
  return message ? <p className="animate-fade-in rounded-2xl bg-success-50 px-4 py-3 text-sm text-success-700" role="status">{message}</p> : null;
}

export function ProfileForm({ action, initial, email }: { action: Action; initial: { fullName: string; phone: string; avatarUrl: string | null }; email: string }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = { ...initial, ...state.values };
  const err = state.fieldErrors ?? {};
  return (
    <form action={formAction} data-unsaved-guard className="space-y-5">
      <Saved state={state} />
      <FormError message={state.error} />
      <div className="flex justify-center"><AvatarPhotoPicker current={initial.avatarUrl} error={err.photo} size={120} /></div>
      <Field label="Full name" error={err.fullName}><TextInput icon={User} name="fullName" defaultValue={v.fullName} maxLength={120} required invalid={!!err.fullName} /></Field>
      <Field label="Email" hint="Your sign-in email. Ask an admin to change it."><TextInput icon={Mail} value={email} readOnly disabled /></Field>
      <Field label="Phone" error={err.phone}><TextInput icon={Phone} name="phone" inputMode="tel" defaultValue={v.phone} placeholder="0788 123 456" invalid={!!err.phone} /></Field>
      <Button pending={pending} className="w-full">Save Profile</Button>
    </form>
  );
}

export function PasswordForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const err = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="space-y-4" key={state.message ?? "pw"}>
      <Saved state={state} />
      <FormError message={state.error} />
      <Field label="Current password" error={err.currentPassword}><PasswordInput icon={KeyRound} name="currentPassword" autoComplete="current-password" required invalid={!!err.currentPassword} /></Field>
      <Field label="New password" error={err.newPassword}><PasswordInput meter icon={KeyRound} name="newPassword" autoComplete="new-password" required invalid={!!err.newPassword} /></Field>
      <Field label="Confirm new password" error={err.confirm}><PasswordInput matches="newPassword" icon={KeyRound} name="confirm" autoComplete="new-password" required invalid={!!err.confirm} /></Field>
      <Button pending={pending} variant="navy" className="w-full">Change Password</Button>
    </form>
  );
}

export function OrganizationForm({ action, initial, canEdit }: { action: Action; initial: Record<string, string> & { logoUrl?: string }; canEdit: boolean }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = { ...initial, ...state.values };
  const err = state.fieldErrors ?? {};
  return (
    <form action={formAction} data-unsaved-guard className="space-y-5">
      <Saved state={state} />
      <FormError message={state.error} />
      <fieldset disabled={!canEdit} className="space-y-5">
        <div className="flex items-center gap-4"><AvatarPhotoPicker name="logo" current={initial.logoUrl ?? null} error={err.logo} size={96} /><p className="text-sm text-muted">Logo printed on receipts and reports. JPG, PNG or WebP, up to 5 MB.</p></div>
        <div className="space-y-5 lg:grid lg:grid-cols-2 lg:gap-x-6 lg:gap-y-5 lg:space-y-0">
          <Field label="Organization name" error={err.name}><TextInput icon={Building2} name="name" defaultValue={v.name} maxLength={120} required invalid={!!err.name} /></Field>
          <Field label="Type of business" error={err.businessType}><TextInput icon={Store} name="businessType" defaultValue={v.businessType} maxLength={80} placeholder="e.g. Real Estate & Rental Management" /></Field>
          <Field label="Email" error={err.email}><TextInput icon={Mail} type="email" name="email" defaultValue={v.email} invalid={!!err.email} /></Field>
          <Field label="Phone" error={err.phone}><TextInput icon={Phone} name="phone" inputMode="tel" defaultValue={v.phone} invalid={!!err.phone} /></Field>
          <Field label="Address" error={err.address} className="lg:col-span-2"><TextInput icon={MapPin} name="address" defaultValue={v.address} maxLength={200} placeholder="e.g. KG 11 Ave, Kacyiru" /></Field>
          <Field label="Sector" error={err.sector}><TextInput name="sector" defaultValue={v.sector} maxLength={60} /></Field>
          <Field label="District" error={err.district}><TextInput name="district" defaultValue={v.district} maxLength={60} /></Field>
          <Field label="City" error={err.city}><TextInput name="city" defaultValue={v.city} maxLength={60} /></Field>
        </div>
      </fieldset>
      {canEdit && <Button pending={pending} className="w-full lg:w-auto">Update Details</Button>}
    </form>
  );
}

export function RentRulesForm({ action, initial, canEdit }: { action: Action; initial: { gracePeriodDays: number }; canEdit: boolean }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const err = state.fieldErrors ?? {};
  return (
    <form action={formAction} data-unsaved-guard className="space-y-5">
      <Saved state={state} />
      <FormError message={state.error} />
      <Field label="Grace days before rent counts as overdue" error={err.gracePeriodDays} hint="Default for new leases. Each lease can still set its own.">
        <TextInput icon={Hourglass} name="gracePeriodDays" inputMode="numeric" defaultValue={state.values?.gracePeriodDays ?? String(initial.gracePeriodDays)} disabled={!canEdit} invalid={!!err.gracePeriodDays} />
      </Field>
      {canEdit && <Button pending={pending} className="w-full lg:w-auto">Save Rent Rules</Button>}
    </form>
  );
}

export function PaymentDetailsForm({ action, initial, canEdit }: { action: Action; initial: Record<string, string>; canEdit: boolean }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = { ...initial, ...state.values };
  const err = state.fieldErrors ?? {};
  return (
    <form action={formAction} data-unsaved-guard className="space-y-6">
      <Saved state={state} />
      <FormError message={state.error} />
      <fieldset disabled={!canEdit} className="space-y-6">
        <section>
          <h3 className="mb-3 flex items-center gap-2 font-semibold text-navy-900"><Smartphone className="size-4 text-warning-600" />Mobile money</h3>
          <div className="space-y-4 lg:grid lg:grid-cols-3 lg:gap-4 lg:space-y-0">
            <Field label="MoMo number" error={err.momoNumber}><TextInput name="momoNumber" inputMode="tel" defaultValue={v.momoNumber} placeholder="0788 123 456" invalid={!!err.momoNumber} /></Field>
            <Field label="Registered name" error={err.momoName}><TextInput name="momoName" defaultValue={v.momoName} maxLength={120} /></Field>
            <Field label="MoMo Pay merchant code" error={err.momoCode}><TextInput name="momoCode" defaultValue={v.momoCode} maxLength={30} placeholder="Optional" /></Field>
          </div>
        </section>
        <section>
          <h3 className="mb-3 flex items-center gap-2 font-semibold text-navy-900"><Landmark className="size-4 text-info-600" />Bank account</h3>
          <div className="space-y-4 lg:grid lg:grid-cols-3 lg:gap-4 lg:space-y-0">
            <Field label="Bank" error={err.bankName}><TextInput name="bankName" defaultValue={v.bankName} maxLength={120} placeholder="e.g. Bank of Kigali" /></Field>
            <Field label="Account name" error={err.bankAccountName}><TextInput name="bankAccountName" defaultValue={v.bankAccountName} maxLength={120} /></Field>
            <Field label="Account number" error={err.bankAccountNumber}><TextInput name="bankAccountNumber" defaultValue={v.bankAccountNumber} maxLength={60} /></Field>
          </div>
        </section>
        <Field label="Note on receipts" error={err.receiptNote} hint="e.g. Pay by the 5th. Put your unit number as the reference."><TextArea name="receiptNote" defaultValue={v.receiptNote} maxLength={300} rows={3} /></Field>
      </fieldset>
      {canEdit && <Button pending={pending} className="w-full lg:w-auto">Save Payment Details</Button>}
    </form>
  );
}

export function PreferencesForm({ action, prefs }: { action: Action; prefs: { type: string; label: string; description: string; group: string; inApp: boolean }[] }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const groups = [...new Set(prefs.map((p) => p.group))];
  return (
    <form action={formAction} className="space-y-5">
      <Saved state={state} />
      <div className="grid gap-4 md:grid-cols-2">
        {groups.map((g) => (
          <fieldset key={g} className="rounded-3xl bg-lavender-100/70 p-4">
            <legend className="sr-only">{g}</legend>
            <p className="mb-2 font-semibold text-navy-900">{g}</p>
            <div className="space-y-3">
              {prefs.filter((p) => p.group === g).map((p) => (
                <label key={p.type} className="flex cursor-pointer items-start justify-between gap-4">
                  <span><span className="block text-sm font-medium text-navy-900">{p.label}</span><span className="block text-xs text-muted">{p.description}</span></span>
                  <span className="relative mt-0.5 inline-flex shrink-0">
                    <input type="checkbox" name="types" value={p.type} defaultChecked={p.inApp} className="peer sr-only" />
                    <span className="h-6 w-11 rounded-full bg-lavender-300 transition-colors peer-checked:bg-coral-500 peer-focus-visible:ring-2 peer-focus-visible:ring-coral-300" />
                    <span className="absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <p className="text-xs text-muted">These are alerts inside Ituze (the bell). Email and SMS alerts come once a provider is connected.</p>
      <Button pending={pending} className="w-full lg:w-auto">Save Changes</Button>
    </form>
  );
}
