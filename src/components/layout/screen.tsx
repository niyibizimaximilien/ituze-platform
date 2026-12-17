import Link from "next/link";
import { ChevronLeft, Home, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { HeaderTabs, type TabItem } from "@/components/ui/tabs";

/**
 * One page frame, two presentations:
 * - mobile: navy header (title, back/home, search, segmented tabs) flowing
 *   into a light panel through the S-curve seen in every mockup;
 * - desktop: large title + subtitle with actions, inside the app shell.
 */
export function Screen({
  title, mobileTitle, subtitle, back, tabs, actions, mobileSearch = true, mobileHeaderExtra, mobileAction, children, className, home = "/dashboard",
}: {
  /** Where the phone header's home icon goes (the tenant portal uses /portal). */
  home?: string;
  title: string;
  mobileTitle?: string;
  subtitle?: string;
  back?: string;
  tabs?: TabItem[];
  actions?: React.ReactNode;
  mobileSearch?: boolean;
  /** Extra content under the mobile title row (e.g. the Ituze mark on Unit Setup). */
  mobileHeaderExtra?: React.ReactNode;
  /** Replaces the search icon at the top right on phones (e.g. Edit on Tenant Profile). */
  mobileAction?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <>
      {/* Phone header */}
      <div className="lg:hidden">
        <div className="bg-surface">
          <header className="rounded-bl-[var(--radius-panel-sm)] bg-navy-900 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-6 text-white">
            <div className="flex items-center justify-between">
              {back ? (
                <Link href={back} aria-label="Back" className="-ml-1 rounded-full p-1.5 hover:bg-white/10"><ChevronLeft className="size-6" /></Link>
              ) : (
                <Link href={home} aria-label="Home" className="rounded-full p-1.5 hover:bg-white/10"><Home className="size-[22px]" strokeWidth={1.75} /></Link>
              )}
              <h1 className="min-w-0 truncate px-2 text-[21px] font-semibold">{mobileTitle ?? title}</h1>
              {mobileAction ? mobileAction : mobileSearch ? (
                <Link href="/search" aria-label="Search" className="rounded-full p-1.5 hover:bg-white/10"><Search className="size-[22px]" strokeWidth={1.75} /></Link>
              ) : (
                <span className="size-9" />
              )}
            </div>
            {mobileHeaderExtra}
            {tabs && <HeaderTabs items={tabs} />}
          </header>
        </div>
      </div>

      {/* Desktop title row */}
      <div className="hidden px-8 pt-6 lg:block">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            {back && (
              <Link href={back} className="mb-2 inline-flex items-center gap-1 text-sm text-muted hover:text-navy-900"><ChevronLeft className="size-4" /> Back</Link>
            )}
            <h1 className="text-[32px] font-bold tracking-tight text-navy-900">{title}</h1>
            {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-3">{actions}</div>}
        </div>
      </div>

      {/* Page body, rendered once: the curved light panel on phones, plain on desktop. */}
      <div className="bg-navy-900 lg:bg-transparent">
        <main className={cn("min-h-[70dvh] rounded-tr-[var(--radius-panel-sm)] bg-surface px-4 pt-6 pb-32 lg:min-h-0 lg:rounded-none lg:bg-transparent lg:px-8 lg:pt-0 lg:pb-10", className)}>{children}</main>
      </div>
    </>
  );
}
