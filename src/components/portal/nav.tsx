"use client";

import Link from "next/link";
import { Bell, CreditCard, FileText, Home, MessageSquare, User, Wallet, Wrench, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { Wordmark } from "@/components/brand/logo";
import { LinkSpinner, usePendingHref } from "@/components/layout/nav-pending";

type Item = { key: string; label: string; href: string; icon: LucideIcon; exact?: boolean; tile?: string };

/** Desktop sidebar of the tenant portal. */
const SIDEBAR: Item[] = [
  { key: "home", label: "Home", href: "/portal", icon: Home, exact: true },
  { key: "lease", label: "My Lease", href: "/portal/lease", icon: FileText },
  { key: "payments", label: "Payments", href: "/portal/payments", icon: CreditCard },
  { key: "pay", label: "Pay Rent", href: "/portal/pay", icon: Wallet },
  { key: "repairs", label: "Repairs", href: "/portal/repairs", icon: Wrench },
  { key: "messages", label: "Messages", href: "/portal/messages", icon: MessageSquare },
  { key: "notifications", label: "Notifications", href: "/portal/notifications", icon: Bell },
  { key: "account", label: "My Account", href: "/portal/account", icon: User },
];

/** Phone bottom bar: same coloured tiles as the staff app. */
const TABS: Item[] = [
  { key: "home", label: "Home", href: "/portal", icon: Home, exact: true, tile: "bg-coral-500" },
  { key: "payments", label: "Payments", href: "/portal/payments", icon: CreditCard, tile: "bg-[#ff9a1f]" },
  { key: "repairs", label: "Repairs", href: "/portal/repairs", icon: Wrench, tile: "bg-[#7b4dff]" },
  { key: "messages", label: "Messages", href: "/portal/messages", icon: MessageSquare, tile: "bg-[#3d7bff]" },
  { key: "account", label: "Me", href: "/portal/account", icon: User, tile: "bg-lavender-400" },
];

function useActive() {
  const { isActive, onNavigate } = usePendingHref();
  // "Pay rent" lives under Payments on phones.
  const active = (i: Item) => (i.exact ? isActive(i.href) && !SIDEBAR.some((s) => !s.exact && isActive(s.href)) : isActive(i.href) || (i.key === "payments" && isActive("/portal/pay")));
  return { active, onNavigate };
}

export function PortalSidebar({ orgName, unreadMessages }: { orgName: string; unreadMessages: number }) {
  const { active, onNavigate } = useActive();
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col rounded-tr-[3rem] rounded-br-[2rem] bg-navy-900 px-4 py-7 lg:flex xl:w-[17rem]">
      <Link href="/portal" className="px-3"><Wordmark /></Link>
      <p className="mt-2 truncate px-3 text-sm text-white/60">{orgName}</p>
      <nav className="mt-8 flex-1 overflow-y-auto scrollbar-none" aria-label="Main">
        <ul className="space-y-1">
          {SIDEBAR.map((n) => {
            const on = n.key === "payments" ? active({ ...n, key: "x" }) : active(n);
            return (
              <li key={n.key}>
                <Link
                  href={n.href}
                  onClick={onNavigate(n.href)}
                  aria-current={on ? "page" : undefined}
                  className={cn("flex items-center gap-3.5 rounded-2xl px-4 py-2.5 text-[15px] transition-colors", on ? "bg-coral-500 font-medium text-white shadow-[0_10px_20px_-12px_rgb(253_87_95)]" : "text-white/85 hover:bg-white/8 hover:text-white")}
                >
                  <n.icon className="size-5" strokeWidth={1.75} aria-hidden />
                  <span className="flex-1">{n.label}</span>
                  <LinkSpinner />
                  {n.key === "messages" && unreadMessages > 0 && <span className={cn("rounded-full px-2 text-xs", on ? "bg-white text-coral-600" : "bg-coral-500 text-white")}>{unreadMessages}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="mt-4 rounded-3xl bg-linear-to-b from-lavender-300/25 to-lavender-400/15 p-4 text-white [@media(max-height:820px)]:hidden">
        <p className="text-[15px] leading-snug font-semibold">Something wrong at home?</p>
        <p className="mt-1 text-sm text-white/70">Report it with a photo and follow the repair here.</p>
        <Link href="/portal/repairs/new" className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-coral-500 py-2.5 text-sm font-medium hover:bg-coral-600">
          <Wrench className="size-4" /> Report a Repair
        </Link>
      </div>
    </aside>
  );
}

export function PortalBottomNav({ unreadMessages }: { unreadMessages: number }) {
  const { active, onNavigate } = useActive();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 rounded-t-[1.75rem] bg-navy-900 px-3 pt-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgb(28_33_65/0.35)] lg:hidden" aria-label="Main">
      <ul className="mx-auto flex max-w-md justify-between">
        {TABS.map((t) => {
          const on = active(t);
          return (
            <li key={t.key}>
              <Link href={t.href} onClick={onNavigate(t.href)} aria-current={on ? "page" : undefined} className={cn("flex w-16 flex-col items-center gap-1 text-[11px] transition-transform active:scale-95", on ? "font-semibold text-white" : "text-white/75")}>
                <span className={cn("relative inline-flex size-10 items-center justify-center rounded-xl transition", t.tile, on ? "ring-2 ring-white/80 ring-offset-2 ring-offset-navy-900" : "opacity-80")}>
                  <t.icon className="size-5" strokeWidth={1.9} />
                  {t.key === "messages" && unreadMessages > 0 && <span className="absolute -top-1 -right-1 min-w-4 rounded-full bg-coral-500 px-1 text-center text-[10px] leading-4 font-semibold text-white ring-2 ring-navy-900">{unreadMessages}</span>}
                  <LinkSpinner className="absolute -top-1 -left-1 size-3.5 border-white bg-navy-900 border-t-transparent" />
                </span>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
