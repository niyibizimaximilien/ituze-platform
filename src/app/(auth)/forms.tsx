"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Building2, Lock, Mail, Phone, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormError, TextInput } from "@/components/ui/form";
import { initialFormState } from "@/lib/action-state";
import { acceptInviteAction, forgotPasswordAction, joinPortalAction, loginAction, registerAction, resetPasswordAction } from "./actions";

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action, pending] = useActionState(loginAction, initialFormState);
  return (
    <form action={action} className="space-y-5" noValidate>
      {notice && <p className="rounded-2xl bg-success-50 px-4 py-3 text-sm text-success-700">{notice}</p>}
      <FormError message={state.error} />
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="Email or phone" error={state.fieldErrors?.email}>
        <TextInput icon={Mail} name="email" type="text" inputMode="email" autoComplete="username" placeholder="you@example.com or 078..." defaultValue={state.values?.email} invalid={!!state.fieldErrors?.email} required />
      </Field>
      <Field label="Password" error={state.fieldErrors?.password}>
        <TextInput icon={Lock} name="password" type="password" autoComplete="current-password" placeholder="Your password" invalid={!!state.fieldErrors?.password} required />
      </Field>
      <div className="text-right">
        <Link href="/forgot-password" className="text-sm font-medium text-coral-500 hover:text-coral-600">Forgot password?</Link>
      </div>
      <Button size="lg" arrow pending={pending}>{pending ? "Signing in..." : "Sign In"}</Button>
    </form>
  );
}

export function RegisterForm() {
  const [state, action, pending] = useActionState(registerAction, initialFormState);
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      <FormError message={state.error} />
      <Field label="Full Name" error={e.fullName}>
        <TextInput icon={User} name="fullName" autoComplete="name" placeholder="e.g. Fiston Giraneza" defaultValue={v.fullName} invalid={!!e.fullName} />
      </Field>
      <Field label="Company or Portfolio Name" error={e.organizationName}>
        <TextInput icon={Building2} name="organizationName" autoComplete="organization" placeholder="e.g. Ituze Real Estate Ltd" defaultValue={v.organizationName} invalid={!!e.organizationName} />
      </Field>
      <Field label="Email" error={e.email}>
        <TextInput icon={Mail} name="email" type="email" autoComplete="email" placeholder="you@example.com" defaultValue={v.email} invalid={!!e.email} />
      </Field>
      <Field label="Phone Number" error={e.phone} hint="Optional">
        <TextInput icon={Phone} name="phone" type="tel" autoComplete="tel" placeholder="+250 788 123 456" defaultValue={v.phone} invalid={!!e.phone} />
      </Field>
      <Field label="Password" error={e.password} hint="At least 8 characters, with a letter and a number.">
        <TextInput icon={Lock} name="password" type="password" autoComplete="new-password" placeholder="Create a password" invalid={!!e.password} />
      </Field>
      <Button size="lg" arrow pending={pending}>{pending ? "Creating account..." : "Create Account"}</Button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(forgotPasswordAction, initialFormState);
  if (state.message) return <p className="rounded-2xl bg-success-50 px-4 py-4 text-success-700">{state.message}</p>;
  return (
    <form action={action} className="space-y-5" noValidate>
      <Field label="Email" error={state.fieldErrors?.email}>
        <TextInput icon={Mail} name="email" type="email" autoComplete="email" placeholder="you@example.com" defaultValue={state.values?.email} invalid={!!state.fieldErrors?.email} />
      </Field>
      <Button size="lg" arrow pending={pending}>{pending ? "Sending..." : "Send Reset Link"}</Button>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, initialFormState);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      <FormError message={state.error} />
      <input type="hidden" name="token" value={token} />
      <Field label="New Password" error={e.password} hint="At least 8 characters, with a letter and a number.">
        <TextInput icon={Lock} name="password" type="password" autoComplete="new-password" placeholder="New password" invalid={!!e.password} />
      </Field>
      <Field label="Confirm Password" error={e.confirm}>
        <TextInput icon={Lock} name="confirm" type="password" autoComplete="new-password" placeholder="Repeat the password" invalid={!!e.confirm} />
      </Field>
      <Button size="lg" arrow pending={pending}>{pending ? "Saving..." : "Set New Password"}</Button>
    </form>
  );
}

export function AcceptInviteForm({ token, email, hasAccount, fullName }: { token: string; email: string; hasAccount: boolean; fullName?: string | null }) {
  const [state, action, pending] = useActionState(acceptInviteAction, initialFormState);
  const e = state.fieldErrors ?? {};
  const v = state.values ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      <FormError message={state.error} />
      <input type="hidden" name="token" value={token} />
      <Field label="Email">
        <TextInput icon={Mail} value={email} readOnly disabled />
      </Field>
      {!hasAccount && (
        <>
          <Field label="Full Name" error={e.fullName}>
            <TextInput icon={User} name="fullName" autoComplete="name" defaultValue={v.fullName ?? fullName ?? ""} invalid={!!e.fullName} />
          </Field>
          <Field label="Phone Number" hint="Optional">
            <TextInput icon={Phone} name="phone" type="tel" defaultValue={v.phone} />
          </Field>
        </>
      )}
      <Field label={hasAccount ? "Your Ituze Password" : "Create Password"} error={e.password}>
        <TextInput icon={Lock} name="password" type="password" autoComplete={hasAccount ? "current-password" : "new-password"} invalid={!!e.password} />
      </Field>
      <Button size="lg" arrow pending={pending}>{pending ? "Joining..." : "Join Team"}</Button>
    </form>
  );
}

/** Tenant portal: choose a password from the link the manager shared. */
export function JoinPortalForm({ token, signInWith }: { token: string; signInWith: string }) {
  const [state, action, pending] = useActionState(joinPortalAction, initialFormState);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      <FormError message={state.error} />
      <input type="hidden" name="token" value={token} />
      <Field label="You will sign in with" hint="Your property manager set this. Ask them if it needs changing.">
        <TextInput icon={signInWith.includes("@") ? Mail : Phone} value={signInWith} readOnly disabled />
      </Field>
      <Field label="Choose a Password" error={e.password} hint="At least 8 characters, with a letter and a number.">
        <TextInput icon={Lock} name="password" type="password" autoComplete="new-password" placeholder="New password" invalid={!!e.password} />
      </Field>
      <Field label="Confirm Password" error={e.confirm}>
        <TextInput icon={Lock} name="confirm" type="password" autoComplete="new-password" placeholder="Repeat the password" invalid={!!e.confirm} />
      </Field>
      <Button size="lg" arrow pending={pending}>{pending ? "Opening your account..." : "Open My Account"}</Button>
    </form>
  );
}
