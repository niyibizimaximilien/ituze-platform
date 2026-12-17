import Link from "next/link";
import { redirect } from "next/navigation";
import { getActor, getPlatformAdmin } from "@/server/auth/current";
import { AuthFrame } from "../auth-frame";
import { LoginForm } from "../forms";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string }> }) {
  if (await getPlatformAdmin()) redirect("/admin");
  if (await getActor()) redirect("/dashboard");
  const sp = await searchParams;
  return (
    <AuthFrame
      title="Welcome back"
      subtitle="Sign in to manage your rentals."
      footer={<>New to Ituze? <Link href="/register" className="font-medium text-coral-500">Create an account</Link></>}
    >
      <LoginForm next={sp.next} notice={sp.reset ? "Your password was changed. Sign in with the new one." : undefined} />
    </AuthFrame>
  );
}
