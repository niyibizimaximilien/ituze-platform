import { ShieldOff } from "lucide-react";
import { HouseMark } from "@/components/brand/logo";
import { IconTile } from "@/components/ui/icon-tile";
import { signOutAction } from "../(auth)/actions";

export const metadata = { title: "No access" };

export default function NoAccessPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-md rounded-[2rem] bg-white/80 p-8 text-center shadow-card">
        <HouseMark className="mx-auto size-10" />
        <IconTile icon={ShieldOff} tone="coral" size="lg" className="mx-auto mt-6" />
        <h1 className="mt-4 text-2xl font-semibold text-navy-900">You don&apos;t have access to this</h1>
        <p className="mt-2 text-muted">Your role doesn&apos;t include this page, or your account isn&apos;t active in an organization. Ask your administrator if you need access.</p>
        <div className="mt-6 flex justify-center gap-3">
          <a href="/dashboard" className="rounded-2xl bg-lavender-100 px-5 py-2.5 font-medium text-navy-900">Go to Dashboard</a>
          <form action={signOutAction}><button className="rounded-2xl px-5 py-2.5 font-medium text-coral-600 hover:bg-coral-50">Sign out</button></form>
        </div>
      </div>
    </div>
  );
}
