"use client";

import Link from "next/link";
import { Building2, LayoutDashboard, ScrollText, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { Wordmark } from "@/components/brand/logo";
import { LinkSpinner, usePendingHref } from "@/components/layout/nav-pending";

type Item = { href: string; label: string; short: string; icon: LucideIcon; tile: string; exact?: boolean };

export const ADMIN_NAV: Item[] = [
  { href: "/admin", label: "Overview", short: "Overview", icon: LayoutDashboard, tile: "bg-coral-500", exact: true },
  { href: "/admin/organizations", label: "Organizations", short: "Orgs", icon: Building2, tile: "bg-[#7b4dff]" },
  { href: "/admin/users", label: "People", short: "People", icon: Users, tile: "bg-[#3d7bff]" },
  { href: "/admin/audit", label: "Audit log", short: "Audit", icon: ScrollText, tile: "bg-[#ff9a1f]" },
];

function useActive() {
  const { isActive, onNavigate } = usePendingHref();
  const active = (i: Item) => (i.exact ? isActive(i.href) && !ADMIN_NAV.some((o) => o !== i && isActive(o.href)) : isActive(i.href));
  return { active, onNavigate };
}

/** Desktop sidebar of the platform console. Same navy frame as the app, marked as the console. */
export function AdminSidebar({ suspendedOrgs }: { suspendedOrgs: number }) {
  const { active, onNavigate } = useActive();
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col rounded-tr-[3rem] rounded-br-[2rem] bg-navy-900 px-4 py-7 lg:flex xl:w-[17rem]">
      <Link href="/admin" className="px-3"><Wordmark /></Link>
      <p className="mx-3 mt-5 inline-flex w-fit items-center gap-1.5 rounded-full bg-coral-500/15 px-3 py-1 text-xs font-semibold tracking-wide text-coral-200 uppercase">
        <ShieldCheck className="size-3.5" /> Platform console
      </p>
      <nav className="mt-6 flex-1" aria-label="Console">
        <ul className="space-y-1">
          {ADMIN_NAV.map((n) => {
            const on = active(n);
            return (
              <li key={n.href}>
                <Link
                  href={n.href}
                  onClick={onNavigate(n.href)}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3.5 rounded-2xl px-4 py-2.5 text-[15px] transition-colors",
                    on ? "bg-coral-500 font-medium text-white shadow-[0_10px_20px_-12px_rgb(253_87_95)]" : "text-white/85 hover:bg-white/8 hover:text-white",
                  )}
                >
                  <n.icon className="size-5" strokeWidth={1.75} aria-hidden />
                  <span className="flex-1">{n.label}</span>
                  <LinkSpinner />
                  {n.href === "/admin/organizations" && suspendedOrgs > 0 && (
                    <span className={cn("rounded-full px-2 text-xs", on ? "bg-white text-coral-600" : "bg-white/15 text-white")} title="Suspended organizations">{suspendedOrgs}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="rounded-3xl bg-gradient-to-b from-lavender-300/25 to-lavender-400/15 p-4 text-sm text-white/85">
        <p className="font-semibold text-white">Every action is recorded</p>
        <p className="mt-1 leading-snug">Suspensions and reactivations go to the audit log with your name and reason.</p>
      </div>
    </aside>
  );
}

/** Phone bottom bar of the console: four tabs, same style as the app's. */
export function AdminBottomNav() {
  const { active, onNavigate } = useActive();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 rounded-t-[1.75rem] bg-navy-900 px-3 pt-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgb(28_33_65/0.35)] lg:hidden" aria-label="Console">
      <ul className="mx-auto flex max-w-md justify-between">
        {ADMIN_NAV.map((t) => {
          const on = active(t);
          return (
            <li key={t.href}>
              <Link href={t.href} onClick={onNavigate(t.href)} aria-current={on ? "page" : undefined} className={cn("flex w-[4.5rem] flex-col items-center gap-1 text-[11px] transition-transform active:scale-95", on ? "font-semibold text-white" : "text-white/75")}>
                <span className={cn("relative inline-flex size-10 items-center justify-center rounded-xl transition", t.tile, on ? "ring-2 ring-white/80 ring-offset-2 ring-offset-navy-900" : "opacity-80")}>
                  <t.icon className="size-5" strokeWidth={1.9} />
                  <LinkSpinner className="absolute -top-1 -right-1 size-3.5 border-white bg-navy-900 border-t-transparent" />
                </span>
                {t.short}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
