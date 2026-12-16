"use client";

import Link from "next/link";
import { Suspense, use } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { Wordmark } from "@/components/brand/logo";
import { NAV } from "./nav";
import { LinkSpinner, usePendingHref, type UnreadCounts } from "./nav-pending";

export function Sidebar({ allowed, unread, canAddProperty }: { allowed: string[]; unread: Promise<UnreadCounts>; canAddProperty: boolean }) {
  const { isActive, onNavigate } = usePendingHref();
  const items = NAV.filter((n) => allowed.includes(n.key) && n.key !== "notifications");
  const main = items.filter((n) => n.group === "main");
  const admin = items.filter((n) => n.group === "admin");

  const link = (n: (typeof NAV)[number]) => {
    const active = isActive(n.href);
    return (
      <li key={n.key}>
        <Link
          href={n.href}
          onClick={onNavigate(n.href)}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex items-center gap-3.5 rounded-2xl px-4 py-2.5 text-[15px] transition-colors",
            active ? "bg-coral-500 font-medium text-white shadow-[0_10px_20px_-12px_rgb(253_87_95)]" : "text-white/85 hover:bg-white/8 hover:text-white",
          )}
        >
          <n.icon className="size-5" strokeWidth={1.75} aria-hidden />
          <span className="flex-1">{n.label}</span>
          <LinkSpinner />
          {n.key === "messages" && (
            <Suspense fallback={null}>
              <MessagesBadge unread={unread} active={active} />
            </Suspense>
          )}
        </Link>
      </li>
    );
  };

  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col rounded-tr-[3rem] rounded-br-[2rem] bg-navy-900 px-4 py-7 lg:flex xl:w-[17rem]">
      <Link href="/dashboard" className="px-3">
        <Wordmark />
      </Link>
      <nav className="mt-9 flex-1 overflow-y-auto scrollbar-none" aria-label="Main">
        <ul className="space-y-1">{main.map(link)}</ul>
        {admin.length > 0 && (
          <>
            <div className="mx-4 my-4 h-px bg-white/10" />
            <ul className="space-y-1">{admin.map(link)}</ul>
          </>
        )}
      </nav>
      <div className="mt-4 rounded-3xl bg-gradient-to-b [@media(max-height:900px)]:hidden from-lavender-300/25 to-lavender-400/15 p-4 text-white">
        <BuildingsArt />
        <p className="mt-2 text-[15px] font-semibold leading-snug">Manage your properties better</p>
        {canAddProperty && (
          <Link href="/properties/new" className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-coral-500 py-2.5 text-sm font-medium hover:bg-coral-600">
            <Plus className="size-4" /> Add Property
          </Link>
        )}
      </div>
    </aside>
  );
}

function MessagesBadge({ unread, active }: { unread: Promise<UnreadCounts>; active: boolean }) {
  const { unreadMessages } = use(unread);
  if (unreadMessages <= 0) return null;
  return (
    <span className={cn("rounded-full px-2 text-xs", active ? "bg-white text-coral-600" : "bg-coral-500 text-white")}>{unreadMessages}</span>
  );
}

/** Small brand-coloured building cluster for the sidebar card. */
function BuildingsArt() {
  return (
    <svg viewBox="0 0 160 64" className="h-16 w-full" aria-hidden>
      <rect x="20" y="22" width="34" height="38" rx="4" fill="#aea0fd" />
      <rect x="50" y="8" width="38" height="52" rx="4" fill="#8b7cf6" />
      <rect x="84" y="18" width="32" height="42" rx="4" fill="#fd7260" />
      <rect x="112" y="30" width="28" height="30" rx="4" fill="#d5d6f8" />
      {[0, 1, 2, 3].map((r) =>
        [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={57 + c * 10} y={15 + r * 10} width="5" height="5" rx="1" fill="#fff" opacity=".85" />),
      )}
      {[0, 1, 2].map((r) => <rect key={r} x={92} y={25 + r * 10} width="16" height="4" rx="1" fill="#fff" opacity=".8" />)}
      <rect x="0" y="59" width="160" height="5" rx="2.5" fill="#fff" opacity=".25" />
    </svg>
  );
}
