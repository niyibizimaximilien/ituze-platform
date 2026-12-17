"use client";

import { useActionState, useState } from "react";
import { BadgeCheck, Briefcase, Check, Copy, Mail, MessageCircle, Shield, User } from "lucide-react";
import { initialFormState, type FormState } from "@/lib/action-state";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, FormError, SelectInput, TextInput } from "@/components/ui/form";
import { cn } from "@/lib/cn";

type Action<S = FormState> = (s: S, f: FormData) => Promise<S>;
type Role = { id: string; name: string; description: string | null };
type Prop = { id: string; name: string };

function Access({ properties, initialAll, initialIds, error }: { properties: Prop[]; initialAll: boolean; initialIds: string[]; error?: string }) {
  const [all, setAll] = useState(initialAll);
  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 px-1 text-[15px] font-medium text-navy-900">Property access</legend>
      <input type="hidden" name="access" value={all ? "all" : "some"} />
      <div className="grid grid-cols-2 gap-2 rounded-full bg-lavender-200/70 p-1" role="radiogroup" aria-label="Property access">
        {([[true, "All properties"], [false, "Only some"]] as const).map(([v, l]) => (
          <button key={l} type="button" role="radio" aria-checked={all === v} onClick={() => setAll(v)} className={cn("h-10 rounded-full text-sm font-medium", all === v ? "bg-navy-900 text-white" : "text-navy-900")}>{l}</button>
        ))}
      </div>
      {!all && (
        <div className="grid gap-2 sm:grid-cols-2">
          {properties.map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-3 rounded-2xl bg-lavender-100/80 px-4 py-3 has-[:checked]:ring-2 has-[:checked]:ring-coral-400">
              <input type="checkbox" name="propertyIds" value={p.id} defaultChecked={initialIds.includes(p.id)} className="size-4 accent-coral-500" />
              <span className="text-sm text-navy-900">{p.name}</span>
            </label>
          ))}
          {properties.length === 0 && <p className="text-sm text-muted">No properties yet.</p>}
        </div>
      )}
      {error && <p className="px-2 text-sm text-danger-600" role="alert">{error}</p>}
    </fieldset>
  );
}

type InviteState = FormState & { link?: string; delivered?: boolean; email?: string; orgName?: string; roleName?: string };

export function InviteForm({ action, roles, properties }: { action: Action<InviteState>; roles: Role[]; properties: Prop[] }) {
  const [state, formAction, pending] = useActionState(action, initialFormState as InviteState);
  const [copied, setCopied] = useState(false);
  const v = state.values ?? {};
  const err = state.fieldErrors ?? {};
  if (state.message === "invited" && state.link) {
    const text = `You're invited to join ${state.orgName} on Ituze as ${state.roleName}. Accept here: ${state.link}`;
    return (
      <div className="space-y-5 lg:max-w-2xl lg:rounded-[1.75rem] lg:bg-white/70 lg:p-8 lg:shadow-card">
        <div className="flex items-start gap-3 rounded-3xl bg-success-50 p-4 text-success-700"><BadgeCheck className="mt-0.5 size-5 shrink-0" /><p>Invitation created for <b>{state.email}</b>.{state.delivered ? " We emailed the link too." : " Email isn't set up yet, so share the link below yourself."} It works for 7 days.</p></div>
        <div className="rounded-3xl bg-lavender-100/80 p-4"><p className="text-xs text-muted">Invitation link</p><p className="mt-1 text-sm break-all text-navy-900">{state.link}</p></div>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="navy" icon={copied ? <Check className="size-5" /> : <Copy className="size-5" />} onClick={() => navigator.clipboard?.writeText(state.link!).then(() => setCopied(true))}>{copied ? "Copied" : "Copy link"}</Button>
          <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener" className="inline-flex h-12 items-center gap-2 rounded-full bg-success-600 px-6 font-medium text-white"><MessageCircle className="size-5" />Share on WhatsApp</a>
          <ButtonLink href="/team" variant="secondary">Back to team</ButtonLink>
        </div>
      </div>
    );
  }
  return (
    <form action={formAction} className="space-y-5 lg:max-w-3xl lg:rounded-[1.75rem] lg:bg-white/70 lg:p-8 lg:shadow-card">
      <FormError message={state.error} />
      <div className="space-y-5 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:gap-y-5 lg:space-y-0">
        <Field label="Email" error={err.email}><TextInput icon={Mail} type="email" name="email" defaultValue={v.email} placeholder="name@example.com" required invalid={!!err.email} /></Field>
        <Field label="Full name (optional)" error={err.fullName}><TextInput icon={User} name="fullName" defaultValue={v.fullName} placeholder="e.g. Claudine Uwase" maxLength={120} /></Field>
        <Field label="Role" error={err.roleId} className="lg:col-span-2">
          <SelectInput icon={Shield} name="roleId" defaultValue={v.roleId ?? ""} invalid={!!err.roleId} required>
            <option value="">Choose a role</option>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}{r.description ? ` — ${r.description}` : ""}</option>)}
          </SelectInput>
        </Field>
      </div>
      <Access properties={properties} initialAll={v.access !== "some"} initialIds={[]} error={err.propertyIds} />
      <Button pending={pending} icon={<Mail className="size-5" />} className="w-full lg:w-auto">Send Invitation</Button>
    </form>
  );
}

export function MemberForm({ action, roles, properties, initial, lockRole }: { action: Action; roles: Role[]; properties: Prop[]; initial: { roleId: string; title: string; allProperties: boolean; propertyIds: string[] }; lockRole?: string }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = state.values ?? {};
  const err = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="space-y-5">
      <FormError message={state.error} />
      <Field label="Role" error={err.roleId} hint={lockRole}>
        <SelectInput icon={Shield} name="roleId" defaultValue={v.roleId ?? initial.roleId} invalid={!!err.roleId} disabled={!!lockRole}>
          {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </SelectInput>
      </Field>
      {lockRole && <input type="hidden" name="roleId" value={initial.roleId} />}
      <Field label="Job title" error={err.title} hint="Shown under their name, e.g. Kicukiro site manager."><TextInput icon={Briefcase} name="title" defaultValue={v.title ?? initial.title} maxLength={80} /></Field>
      <Access properties={properties} initialAll={v.access ? v.access === "all" : initial.allProperties} initialIds={initial.propertyIds} error={err.propertyIds} />
      <Button pending={pending} className="w-full">Save Changes</Button>
    </form>
  );
}

export function RoleForm({ action, matrix, initial, locked, submitLabel }: {
  action: Action;
  matrix: { module: string; label: string; perms: { key: string; description: string }[] }[];
  initial: { name: string; description: string; permissions: string[] };
  locked?: boolean;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const err = state.fieldErrors ?? {};
  const v = state.values ?? {};
  return (
    <form action={formAction} className="space-y-6">
      <FormError message={state.error} />
      <div className="space-y-5 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:space-y-0">
        <Field label="Role name" error={err.name}><TextInput icon={Shield} name="name" defaultValue={v.name ?? initial.name} maxLength={60} required disabled={locked} /></Field>
        <Field label="Description" error={err.description}><TextInput name="description" defaultValue={v.description ?? initial.description} maxLength={200} disabled={locked} /></Field>
      </div>
      {err.permissions && <p className="rounded-2xl bg-danger-50 px-4 py-3 text-sm text-danger-600" role="alert">{err.permissions}</p>}
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {matrix.map((g) => (
          <fieldset key={g.module} className="rounded-3xl bg-lavender-100/70 p-4">
            <legend className="sr-only">{g.label}</legend>
            <p className="mb-2 font-semibold text-navy-900">{g.label}</p>
            <div className="space-y-2">
              {g.perms.map((p) => (
                <label key={p.key} className={cn("flex items-start gap-3 text-sm", locked ? "opacity-80" : "cursor-pointer")}>
                  <input type="checkbox" name="permissions" value={p.key} defaultChecked={initial.permissions.includes(p.key)} disabled={locked} className="mt-0.5 size-4 accent-coral-500" />
                  <span className="text-navy-900">{p.description}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      {!locked && <Button pending={pending} className="w-full lg:w-auto">{submitLabel}</Button>}
    </form>
  );
}
