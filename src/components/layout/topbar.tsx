import Link from "next/link";
import { Suspense, use } from "react";
import { Bell, ChevronDown, CircleHelp, LogOut, Search, Settings, User } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { signOutAction } from "@/app/(auth)/actions";
import type { UnreadCounts } from "./nav-pending";

export type Viewer = { fullName: string; title: string; avatarUrl: string | null; orgName: string };

/** Desktop top bar: global search, notifications, help and the account menu. */
export function Topbar({ viewer, unread }: { viewer: Viewer; unread: Promise<UnreadCounts> }) {
  return (
    <header className="hidden items-center gap-4 px-8 pt-6 lg:flex">
      <form action="/search" className="flex h-12 w-full max-w-md items-center gap-3 rounded-full bg-white/70 px-5 shadow-card">
        <Search className="size-5 text-navy-700" aria-hidden />
        <input name="q" placeholder="Search tenants, properties, or payments..." className="w-full bg-transparent text-sm outline-none placeholder:text-muted" aria-label="Search" />
      </form>
      <div className="ml-auto flex items-center gap-3">
        <Link href="/notifications" className="relative inline-flex size-12 items-center justify-center rounded-full bg-white/70 text-navy-900 shadow-card hover:bg-white" aria-label="Notifications">
          <Bell className="size-5" />
          <Suspense fallback={null}>
            <BellDot unread={unread} />
          </Suspense>
        </Link>
        <Link href="/help" className="inline-flex size-12 items-center justify-center rounded-full text-navy-900 hover:bg-white/60" aria-label="Help">
          <CircleHelp className="size-5" />
        </Link>
        <details className="group relative">
          <summary className="flex cursor-pointer list-none items-center gap-3 rounded-full bg-white/70 py-1.5 pr-4 pl-1.5 shadow-card hover:bg-white">
            <Avatar name={viewer.fullName} src={viewer.avatarUrl} size={42} round />
            <span className="leading-tight">
              <span className="block text-sm font-semibold text-navy-900">{viewer.fullName}</span>
              <span className="block text-xs text-muted">{viewer.title}</span>
            </span>
            <ChevronDown className="size-4 text-navy-700 transition-transform group-open:rotate-180" />
          </summary>
          <div className="absolute right-0 z-40 mt-2 w-56 rounded-2xl bg-white p-2 shadow-card">
            <p className="px-3 py-2 text-xs text-muted">{viewer.orgName}</p>
            <Link href="/settings/profile" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-lavender-100"><User className="size-4" /> My profile</Link>
            <Link href="/settings" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-lavender-100"><Settings className="size-4" /> Settings</Link>
            <form action={signOutAction}>
              <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-danger-600 hover:bg-danger-50"><LogOut className="size-4" /> Sign out</button>
            </form>
          </div>
        </details>
      </div>
    </header>
  );
}

function BellDot({ unread }: { unread: Promise<UnreadCounts> }) {
  const { unreadNotifications } = use(unread);
  if (unreadNotifications <= 0) return null;
  return (
    <span className="absolute top-3 right-3.5 size-2.5 rounded-full bg-coral-500 ring-2 ring-white">
      <span className="sr-only">{unreadNotifications} unread</span>
    </span>
  );
}
