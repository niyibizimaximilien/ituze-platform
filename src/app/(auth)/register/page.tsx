import Link from "next/link";
import { redirect } from "next/navigation";
import { getActor } from "@/server/auth/current";
import { AuthFrame } from "../auth-frame";
import { RegisterForm } from "../forms";

export const metadata = { title: "Create account" };

export default async function RegisterPage() {
  if (await getActor()) redirect("/dashboard");
  return (
    <AuthFrame
      title="Create your account"
      subtitle="Set up Ituze for your rental portfolio."
      footer={<>Already have an account? <Link href="/login" className="font-medium text-coral-500">Sign in</Link></>}
    >
      <RegisterForm />
    </AuthFrame>
  );
}
