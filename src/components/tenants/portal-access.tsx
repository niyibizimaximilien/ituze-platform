"use client";

import { useActionState, useState } from "react";
import { Check, Copy, KeyRound, Link2, MessageCircle, Smartphone, UserCheck, UserX } from "lucide-react";
import { initialFormState, type FormState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FormError } from "@/components/ui/form";
import { smsLink, whatsappLink } from "@/lib/reminders";

type Status = "none" | "invited" | "active" | "revoked";
type Action = (s: FormState, f: FormData) => Promise<FormState>;

const LABEL: Record<Status, { text: string; tone: "gray" | "amber" | "green" | "red" }> = {
  none: { text: "No account", tone: "gray" },
  invited: { text: "Invited", tone: "amber" },
  active: { text: "Active", tone: "green" },
  revoked: { text: "Closed", tone: "red" },
};

/**
 * Tenant portal access on the tenant profile: open an account, share the
 * set-password link (email goes out automatically when there is one;
 * WhatsApp and SMS open the manager's own apps), resend it, or close access.
 */
export function PortalAccessCard({ status, signInWith, lastLogin, linkExpires, canManage, canInvite, tenantName, phone, invite, revoke }: {
  status: Status; signInWith: string; lastLogin: string | null; linkExpires: string | null; canManage: boolean; canInvite: boolean;
  tenantName: string; phone: string; invite: Action; revoke: Action;
}) {
  const [state, inviteAction, pending] = useActionState(invite, initialFormState);
  const [revokeState, revokeAction, revoking] = useActionState(revoke, initialFormState);
  const [copied, setCopied] = useState(false);
  const link = state.values?.link;
  const first = tenantName.split(/\s+/)[0];
  const text = link ? `Muraho ${first}, ${state.values?.orgName ?? "we"} now use Ituze for rent, receipts and repairs. Open your tenant account here: ${link} You will sign in with ${state.values?.signInWith ?? signInWith}.` : "";
  const s = LABEL[status];

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-medium text-navy-900"><KeyRound className="size-4 text-lavender-600" /> Tenant account</p>
        <Badge tone={s.tone}>{s.text}</Badge>
      </div>
      <p className="mt-1 text-sm text-muted">
        {status === "active" ? `Signs in with ${signInWith}${lastLogin ? ` · last seen ${lastLogin}` : ""}. Sees their lease, payments, receipts and repairs, and messages you here.`
          : status === "invited" ? `Link sent, not opened yet${linkExpires ? ` (expires ${linkExpires})` : ""}. They will sign in with ${signInWith}.`
          : status === "revoked" ? "Access was closed. You can open it again."
          : `Give ${first} their own login to see rent, download receipts, send MoMo payments and report repairs.`}
      </p>
      <FormError message={state.error ?? revokeState.error} />
      {state.message && !state.error && <p className="mt-2 flex items-center gap-1.5 text-sm text-success-700"><Check className="size-4" />{state.message}</p>}
      {revokeState.message && !revokeState.error && <p className="mt-2 text-sm text-success-700">{revokeState.message}</p>}

      {link && (
        <div className="mt-3 rounded-2xl bg-lavender-100 p-3">
          <p className="flex items-center gap-1.5 text-xs text-muted"><Link2 className="size-3.5" /> One-time link, valid 7 days</p>
          <p className="mt-1 truncate text-sm text-navy-900">{link}</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <a href={whatsappLink(phone, text)} target="_blank" rel="noopener" className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-success-600 text-sm font-medium text-white"><MessageCircle className="size-4" />WhatsApp</a>
            <a href={smsLink(phone, text)} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-navy-900 text-sm font-medium text-white"><Smartphone className="size-4" />SMS</a>
            <button type="button" onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true))} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-white text-sm font-medium text-navy-900 shadow-card">{copied ? <Check className="size-4" /> : <Copy className="size-4" />}{copied ? "Copied" : "Copy"}</button>
          </div>
        </div>
      )}

      {canManage && !link && (
        <div className="mt-3 flex flex-wrap gap-2">
          {canInvite && (
            <form action={inviteAction} className="min-w-0 flex-1">
              <Button pending={pending} variant={status === "none" || status === "revoked" ? "primary" : "secondary"} icon={<UserCheck className="size-4" />} className="w-full">
                {status === "none" ? "Open account" : status === "revoked" ? "Reopen access" : status === "invited" ? "Send new link" : "Password reset link"}
              </Button>
            </form>
          )}
          {(status === "active" || status === "invited") && (
            <form action={revokeAction} onSubmit={(e) => { if (!confirm(`Close ${first}'s tenant account? They will be signed out.`)) e.preventDefault(); }}>
              <Button pending={revoking} variant="outline" icon={<UserX className="size-4" />}>Close access</Button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
