import Link from "next/link";
import { AuthFrame } from "../auth-frame";
import { ForgotPasswordForm } from "../forms";

export const metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <AuthFrame
      title="Forgot password"
      subtitle="We'll email you a link to set a new one. Tenants who sign in with a phone number: ask your property manager for a new link."
      footer={<Link href="/login" className="font-medium text-coral-500">Back to sign in</Link>}
    >
      <ForgotPasswordForm />
    </AuthFrame>
  );
}
