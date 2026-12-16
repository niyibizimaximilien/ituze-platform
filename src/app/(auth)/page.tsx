import Image from "next/image";
import { redirect } from "next/navigation";
import { HouseMark } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { getActor } from "@/server/auth/current";

/** Onboarding screen (mockup 4). Signed-in users go straight to the dashboard. */
export default async function WelcomePage() {
  if (await getActor()) redirect("/dashboard");
  return (
    <div className="flex min-h-dvh items-stretch justify-center lg:items-center lg:p-8">
      <div className="flex w-full max-w-md flex-col overflow-hidden bg-white lg:min-h-[800px] lg:rounded-[3rem] lg:shadow-card">
        <div className="flex flex-1 flex-col items-center px-6 pt-12">
          <div className="flex items-center gap-2.5">
            <HouseMark className="size-11" />
            <span className="text-4xl font-semibold text-navy-900">Ituze</span>
          </div>
          <Image src="/illustrations/onboarding.png" alt="Person managing a rental from their phone" width={574} height={485} priority className="mt-8 h-auto w-full max-w-sm" />
        </div>
        <div className="bg-white">
          <div className="rounded-tl-[var(--radius-panel)] bg-navy-900 px-8 pt-12 pb-14 text-center text-white">
            <h1 className="text-4xl font-semibold leading-tight">Manage rentals<br />with ease</h1>
            <p className="mx-auto mt-4 max-w-xs text-lg text-white/75">Track properties, tenants, rent, and maintenance in one simple platform.</p>
            <ButtonLink href="/register" arrow className="mt-8 h-14 rounded-full px-9 text-lg">Get Started</ButtonLink>
            <p className="mt-5 text-white/70">
              Have an account? <a href="/login" className="font-medium text-coral-400 hover:text-coral-200">Sign in</a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
