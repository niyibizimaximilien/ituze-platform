import { ButtonLink } from "@/components/ui/button";
import { AuthFrame } from "../auth-frame";
import { verifyEmailToken } from "../actions";

export const metadata = { title: "Verify email" };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const result = token ? await verifyEmailToken(token) : { ok: false as const, message: "The link is missing its code." };
  return (
    <AuthFrame title={result.ok ? "Email confirmed" : "Couldn't confirm email"}>
      {result.ok ? (
        <p className="mb-6 rounded-2xl bg-success-50 px-4 py-3 text-success-700">Thanks, your email address is confirmed.</p>
      ) : (
        <p className="mb-6 rounded-2xl bg-danger-50 px-4 py-3 text-danger-600">{result.message}</p>
      )}
      <ButtonLink href="/dashboard" size="lg" arrow>Continue</ButtonLink>
    </AuthFrame>
  );
}
