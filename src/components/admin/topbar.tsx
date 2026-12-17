import Link from "next/link";
import { ChevronDown, LogOut, Search, ShieldCheck } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { signOutAction } from "@/app/(auth)/actions";

/** Desktop top bar of the console: find an organization or person, and the admin's account menu. */
export function AdminTopbar({ name, email, avatarUrl, homeOrg }: { name: string; email: string; avatarUrl: string | null; homeOrg: boolean }) {
  return (
    <header className="hidden items-center gap-4 px-8 pt-6 lg:flex">
      <form action="/admin/organizations" className="flex h-12 w-full max-w-md items-center gap-3 rounded-full bg-white/70 px-5 shadow-card">
        <Search className="size-5 text-navy-700" aria-hidden />
        <input name="q" placeholder="Find an organization, owner email or phone..." className="w-full bg-transparent text-sm outline-none placeholder:text-muted" aria-label="Find an organization" />
      </form>
      <div className="ml-auto flex items-center gap-3">
        {homeOrg && <Link href="/dashboard" className="rounded-full px-4 py-2 text-sm font-medium text-navy-900 hover:bg-white/60">My organization →</Link>}
        <details className="group relative">
          <summary className="flex cursor-pointer list-none items-center gap-3 rounded-full bg-white/70 py-1.5 pr-4 pl-1.5 shadow-card hover:bg-white">
            <Avatar name={name} src={avatarUrl} size={42} round />
            <span className="leading-tight">
              <span className="block text-sm font-semibold text-navy-900">{name}</span>
              <span className="flex items-center gap-1 text-xs text-muted"><ShieldCheck className="size-3" /> Super admin</span>
            </span>
            <ChevronDown className="size-4 text-navy-700 transition-transform group-open:rotate-180" />
          </summary>
          <div className="absolute right-0 z-40 mt-2 w-60 rounded-2xl bg-white p-2 shadow-card">
            <p className="truncate px-3 py-2 text-xs text-muted">{email}</p>
            <form action={signOutAction}>
              <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-danger-600 hover:bg-danger-50"><LogOut className="size-4" /> Sign out</button>
            </form>
          </div>
        </details>
      </div>
    </header>
  );
}

/** Sign-out button for the phone header of the overview. */
export function PhoneSignOut() {
  return (
    <form action={signOutAction}>
      <button aria-label="Sign out" className="rounded-full p-1.5 hover:bg-white/10"><LogOut className="size-[22px]" strokeWidth={1.75} /></button>
    </form>
  );
}
