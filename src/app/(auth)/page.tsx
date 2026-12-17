import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BarChart3, Building2, CreditCard, Wrench } from "lucide-react";
import { HouseMark } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { getActor, getPlatformAdmin } from "@/server/auth/current";

const FEATURES = [
  { icon: Building2, title: "Properties & units", body: "Every building, unit and occupancy in one place." },
  { icon: CreditCard, title: "Rent collection", body: "Expected rent, payments, receipts and arrears." },
  { icon: Wrench, title: "Maintenance", body: "Requests, technicians and costs, tracked to done." },
  { icon: BarChart3, title: "Reports", body: "Income, expenses and occupancy you can trust." },
];

/**
 * Onboarding. Phones get mockup 4 exactly; desktops get a full-width layout
 * in the same language (white illustration panel meeting the navy panel
 * through the S-curve) instead of a phone card in the middle of the screen.
 */
export default async function WelcomePage() {
  if (await getPlatformAdmin()) redirect("/admin");
  if (await getActor()) redirect("/dashboard");
  return (
    <>
      {/* Phone: mockup 4 */}
      <div className="flex min-h-dvh flex-col bg-white lg:hidden">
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
              Have an account? <Link href="/login" className="font-medium text-coral-400 hover:text-coral-200">Sign in</Link>
            </p>
          </div>
        </div>
      </div>

      {/* Desktop: full-screen split */}
      <div className="hidden min-h-dvh grid-cols-[1.1fr_1fr] lg:grid">
        <div className="flex flex-col bg-white">
          <header className="flex items-center justify-between px-12 pt-10 xl:px-16">
            <div className="flex items-center gap-3">
              <HouseMark className="size-11" />
              <span className="leading-none">
                <span className="block text-3xl font-semibold text-navy-900">Ituze</span>
                <span className="block text-sm text-muted">Real Estate</span>
              </span>
            </div>
            <Link href="/login" className="rounded-full px-5 py-2.5 font-medium text-navy-900 hover:bg-lavender-100">Sign in</Link>
          </header>
          <div className="flex flex-1 items-center justify-center px-12 py-8 xl:px-20">
            <Image src="/illustrations/onboarding.png" alt="Person managing a rental from their phone" width={574} height={485} priority className="h-auto w-full max-w-2xl" />
          </div>
        </div>
        <div className="bg-white">
          <div className="flex h-full flex-col justify-center rounded-l-[var(--radius-panel)] bg-navy-900 px-14 py-16 text-white xl:px-20">
            <h1 className="text-5xl font-semibold leading-tight xl:text-6xl">Manage rentals<br />with ease</h1>
            <p className="mt-5 max-w-lg text-xl text-white/75">Track properties, tenants, rent, and maintenance in one simple platform.</p>
            <ul className="mt-10 grid max-w-xl grid-cols-2 gap-4">
              {FEATURES.map((f) => (
                <li key={f.title} className="rounded-3xl bg-white/6 p-5">
                  <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-coral-500/15 text-coral-400"><f.icon className="size-5" /></span>
                  <p className="mt-3 font-semibold">{f.title}</p>
                  <p className="mt-1 text-sm text-white/65">{f.body}</p>
                </li>
              ))}
            </ul>
            <div className="mt-10 flex items-center gap-5">
              <ButtonLink href="/register" arrow className="h-14 rounded-full px-9 text-lg">Get Started</ButtonLink>
              <Link href="/login" className="font-medium text-white/80 hover:text-white">I have an account</Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
