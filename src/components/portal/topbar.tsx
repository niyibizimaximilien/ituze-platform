import Link from "next/link";
import { Bell, ChevronDown, LogOut, User, Wallet } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { signOutAction } from "@/app/(auth)/actions";

/** Desktop top bar of the tenant portal: where they live, pay, alerts, account. */
export function PortalTopbar({ name, photo, place, unreadNotes }: { name: string; photo: string | null; place: string | null; unreadNotes: number }) {
  return (
    <header className="hidden items-center gap-4 px-8 pt-6 lg:flex">
      <div className="min-w-0">
        <p className="text-sm text-muted">Tenant account</p>
        <p className="truncate font-semibold text-navy-900">{place ?? "No active lease"}</p>
      </div>
      <div className="ml-auto flex items-center gap-3">
        <Link href="/portal/pay" className="inline-flex h-12 items-center gap-2 rounded-full bg-coral-500 px-5 text-sm font-medium text-white shadow-[0_10px_20px_-12px_rgb(253_87_95)] hover:bg-coral-600">
          <Wallet className="size-4" /> Pay Rent
        </Link>
        <Link href="/portal/notifications" className="relative inline-flex size-12 items-center justify-center rounded-full bg-white/70 text-navy-900 shadow-card hover:bg-white" aria-label="Notifications">
          <Bell className="size-5" />
          {unreadNotes > 0 && <span className="absolute top-3 right-3.5 size-2.5 rounded-full bg-coral-500 ring-2 ring-white"><span className="sr-only">{unreadNotes} unread</span></span>}
        </Link>
        <details className="group relative">
          <summary className="flex cursor-pointer list-none items-center gap-3 rounded-full bg-white/70 py-1.5 pr-4 pl-1.5 shadow-card hover:bg-white">
            <Avatar name={name} src={photo} size={42} round />
            <span className="leading-tight">
              <span className="block text-sm font-semibold text-navy-900">{name}</span>
              <span className="block text-xs text-muted">Tenant</span>
            </span>
            <ChevronDown className="size-4 text-navy-700 transition-transform group-open:rotate-180" />
          </summary>
          <div className="absolute right-0 z-40 mt-2 w-56 rounded-2xl bg-white p-2 shadow-card">
            <Link href="/portal/account" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-lavender-100"><User className="size-4" /> My account</Link>
            <form action={signOutAction}>
              <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-danger-600 hover:bg-danger-50"><LogOut className="size-4" /> Sign out</button>
            </form>
          </div>
        </details>
      </div>
    </header>
  );
}
