"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { LoaderCircle, SendHorizontal, Users, User } from "lucide-react";
import { initialFormState, type FormState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { Field, FormError, SelectInput, TextArea, TextInput } from "@/components/ui/form";
import { cn } from "@/lib/cn";

type Action = (s: FormState, f: FormData) => Promise<FormState>;

/**
 * Reply box under a thread. Clears after a successful send; Enter sends,
 * Shift+Enter adds a line. Optimistic: your message shows as a "Sending…"
 * bubble the moment you press send, and the box empties straight away.
 */
export function Composer({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const ref = useRef<HTMLFormElement>(null);
  const [outgoing, setOutgoing] = useState("");
  useEffect(() => { if (state.message === "sent") ref.current?.reset(); }, [state]);
  return (
    <div>
      {pending && outgoing && (
        <div className="mb-3 flex justify-end" aria-live="polite">
          <div className="max-w-[85%] animate-slide-up rounded-3xl rounded-br-lg bg-navy-900/80 px-4 py-2.5 text-white lg:max-w-[70%]" data-testid="sending-bubble">
            <p className="text-[15px] whitespace-pre-wrap break-words">{outgoing}</p>
            <p className="mt-1 flex items-center justify-end gap-1 text-[11px] text-lavender-300"><LoaderCircle className="size-3 animate-spin" aria-hidden /> Sending…</p>
          </div>
        </div>
      )}
      <form
        ref={ref}
        action={formAction}
        className="flex items-end gap-2"
        onSubmit={(e) => setOutgoing(String(new FormData(e.currentTarget).get("body") ?? "").trim())}
      >
        <div className="min-w-0 flex-1">
          <FormError message={state.error} />
          <textarea
            name="body"
            rows={1}
            required
            maxLength={4000}
            defaultValue={state.message === "sent" ? "" : state.values?.body}
            placeholder="Write a message…"
            aria-label="Message"
            className={cn("block max-h-40 min-h-12 w-full resize-y rounded-3xl bg-white px-5 py-3 text-[15px] text-navy-900 shadow-card outline-none transition-opacity placeholder:text-subtle focus:ring-2 focus:ring-lavender-400", pending && "opacity-40")}
            readOnly={pending}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
          />
          {state.fieldErrors?.body && <p className="px-3 text-sm text-danger-600" role="alert">{state.fieldErrors.body}</p>}
        </div>
        <button disabled={pending} aria-label={pending ? "Sending" : "Send"} aria-busy={pending || undefined} className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-coral-500 text-white shadow-fab transition hover:bg-coral-600 disabled:opacity-70 motion-safe:active:scale-90">
          <SendHorizontal className={cn("size-5 transition-transform duration-300", pending && "translate-x-1 -translate-y-0.5 opacity-60")} />
        </button>
      </form>
    </div>
  );
}

/** New conversation: a tenant, or one or more team members. */
export function NewConversationForm({ action, tenants, staff, initial }: {
  action: Action;
  tenants: { id: string; fullName: string; phone: string; code: string }[];
  staff: { userId: string; name: string; title: string }[];
  initial: { to?: "tenant" | "team"; tenantId?: string };
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = state.values ?? {};
  const err = state.fieldErrors ?? {};
  const [to, setTo] = useState<"tenant" | "team">((v.to as "tenant" | "team") ?? initial.to ?? (tenants.length ? "tenant" : "team"));
  return (
    <form action={formAction} data-unsaved-guard className="space-y-5 lg:max-w-3xl lg:rounded-[1.75rem] lg:bg-white/70 lg:p-8 lg:shadow-card">
      <FormError message={state.error} />
      <input type="hidden" name="to" value={to} />
      <div className="grid grid-cols-2 gap-2 rounded-full bg-lavender-200/70 p-1" role="radiogroup" aria-label="Send to">
        {([["tenant", "A tenant", User], ["team", "Team members", Users]] as const).map(([k, label, Icon]) => (
          <button key={k} type="button" role="radio" aria-checked={to === k} onClick={() => setTo(k)} className={cn("flex h-11 items-center justify-center gap-2 rounded-full text-sm font-medium", to === k ? "bg-navy-900 text-white" : "text-navy-900")}>
            <Icon className="size-4" />{label}
          </button>
        ))}
      </div>
      {to === "tenant" ? (
        <Field label="Tenant" error={err.tenantId}>
          <SelectInput icon={User} name="tenantId" defaultValue={v.tenantId ?? initial.tenantId ?? ""} invalid={!!err.tenantId} required>
            <option value="">Choose a tenant</option>
            {tenants.map((t) => <option key={t.id} value={t.id}>{t.fullName} · {t.code}</option>)}
          </SelectInput>
        </Field>
      ) : (
        <fieldset>
          <legend className="mb-2 px-1 text-[15px] font-medium text-navy-900">Team members</legend>
          {staff.length === 0 ? <p className="text-sm text-muted">No other team members can use messages yet. Invite someone from Team & Roles.</p> : (
            <div className="grid gap-2 sm:grid-cols-2">
              {staff.map((s) => (
                <label key={s.userId} className="flex cursor-pointer items-center gap-3 rounded-2xl bg-lavender-100/80 px-4 py-3 has-[:checked]:ring-2 has-[:checked]:ring-coral-400">
                  <input type="checkbox" name="memberIds" value={s.userId} className="size-4 accent-coral-500" />
                  <span><span className="block text-sm font-medium text-navy-900">{s.name}</span><span className="block text-xs text-muted">{s.title}</span></span>
                </label>
              ))}
            </div>
          )}
          {err.memberIds && <p className="mt-1 px-2 text-sm text-danger-600" role="alert">{err.memberIds}</p>}
        </fieldset>
      )}
      <Field label="Subject (optional)" error={err.subject}><TextInput name="subject" defaultValue={v.subject} maxLength={160} placeholder="e.g. Water cut on Saturday" /></Field>
      <Field label="Message" error={err.body}><TextArea name="body" defaultValue={v.body} maxLength={4000} rows={5} placeholder="Write your message" required /></Field>
      <Button pending={pending} icon={<SendHorizontal className="size-5" />} className="w-full lg:w-auto">Send Message</Button>
    </form>
  );
}
