import Image from "next/image";
import Link from "next/link";
import { HouseMark } from "@/components/brand/logo";

/**
 * Auth screens reuse the onboarding mockup's language: navy block meeting a
 * light panel through the S-curve, the house mark, coral actions.
 */
export function AuthFrame({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[1.05fr_1fr] lg:gap-0 lg:p-4">
      {/* Desktop brand panel */}
      <aside className="relative hidden flex-col overflow-hidden rounded-[2.5rem] bg-white lg:flex">
        <div className="flex items-center gap-2.5 px-10 pt-9">
          <HouseMark className="size-10" />
          <span className="text-3xl font-semibold text-navy-900">Ituze</span>
        </div>
        <div className="flex flex-1 items-center justify-center px-12">
          <Image src="/illustrations/onboarding.png" alt="" width={574} height={485} priority className="h-auto w-full max-w-lg" />
        </div>
        <div className="bg-white">
          <div className="rounded-tl-[var(--radius-panel)] bg-navy-900 px-12 pt-12 pb-14 text-center text-white">
            <p className="text-4xl font-semibold leading-tight">Manage rentals<br />with ease</p>
            <p className="mx-auto mt-4 max-w-sm text-lg text-white/75">Track properties, tenants, rent, and maintenance in one simple platform.</p>
          </div>
        </div>
      </aside>

      {/* Form side */}
      <div className="flex flex-1 flex-col lg:items-center lg:justify-center">
        <div className="bg-surface lg:hidden">
          <header className="rounded-bl-[var(--radius-panel)] bg-navy-900 px-6 pt-10 pb-12 text-white">
            <Link href="/" className="inline-flex items-center gap-2"><HouseMark className="size-9" /><span className="text-2xl font-semibold">Ituze</span></Link>
            <h1 className="mt-6 text-3xl font-semibold">{title}</h1>
            {subtitle && <p className="mt-1 text-white/75">{subtitle}</p>}
          </header>
        </div>
        <div className="flex flex-1 flex-col bg-navy-900 lg:w-full lg:max-w-md lg:flex-none lg:bg-transparent">
          <main className="flex-1 rounded-tr-[var(--radius-panel)] bg-surface px-6 pt-9 pb-12 lg:rounded-[2rem] lg:bg-white/80 lg:p-10 lg:shadow-card">
            <div className="hidden lg:block">
              <h1 className="text-3xl font-bold text-navy-900">{title}</h1>
              {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
              <div className="h-7" />
            </div>
            {children}
            {footer && <div className="mt-8 text-center text-muted">{footer}</div>}
          </main>
        </div>
      </div>
    </div>
  );
}
