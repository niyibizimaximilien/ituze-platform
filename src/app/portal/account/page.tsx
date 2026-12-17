import Link from "next/link";
import { Bell, ChevronRight, FileText, LogOut, Mail, Phone, ShieldCheck, Wallet } from "lucide-react";
import { PortalScreen, Panel, Fact } from "@/components/portal/bits";
import { PasswordForm, PreferencesForm } from "@/components/forms/settings-forms";
import { Avatar } from "@/components/ui/avatar";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import { formatDate } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { signOutAction } from "@/app/(auth)/actions";
import { requireTenant } from "@/server/auth/current";
import { getPreferences } from "@/server/services/notifications";
import { portalProfile } from "@/server/services/portal";
import { isPlaceholderEmail } from "@/server/services/tenant-access";
import { changePasswordAction, savePreferencesAction } from "../actions";

export const metadata = { title: "My Account" };

export default async function AccountPage() {
  const ctx = await requireTenant();
  const [t, prefs] = await Promise.all([portalProfile(ctx), getPreferences(ctx)]);
  const loginEmail = t.user?.email && !isPlaceholderEmail(t.user.email) ? t.user.email : null;

  return (
    <PortalScreen title="My Account" subtitle={`Tenant at ${t.organization.name}`}>
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
        <div className="space-y-4">
          <Panel>
            <div className="flex items-center gap-4">
              <Avatar name={t.fullName} src={t.photoUrl} size={64} round />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-semibold text-navy-900">{t.fullName}</p>
                <p className="truncate text-sm text-muted">{t.code} · {t.organization.name}</p>
              </div>
            </div>
            <div className="mt-3 divide-y divide-lavender-200">
              <Fact label="Sign in with" value={loginEmail ?? formatPhone(t.phone)} />
              <Fact label="Phone" value={formatPhone(t.phone)} />
              {t.email && <Fact label="Email" value={t.email} />}
              {t.emergencyContactName && <Fact label="Emergency contact" value={`${t.emergencyContactName}${t.emergencyContactPhone ? ` · ${formatPhone(t.emergencyContactPhone)}` : ""}`} />}
              {t.user?.lastLoginAt && <Fact label="Last sign-in" value={formatDate(t.user.lastLoginAt)} />}
            </div>
            <p className="mt-3 text-xs text-muted">Your details are kept by {t.organization.name}. To change them, <Link href="/portal/messages" className="font-medium text-coral-500">send them a message</Link>.</p>
          </Panel>

          <Panel className="p-2 lg:p-3">
            <ul>
              <Row href="/portal/lease" icon={FileText} tone="green" label="My lease" />
              <Row href="/portal/pay" icon={Wallet} tone="coral" label="Pay rent" />
              <Row href="/portal/notifications" icon={Bell} tone="violet" label="Notifications" />
            </ul>
          </Panel>

          <Panel title="Contact your manager">
            <div className="divide-y divide-lavender-200">
              <Fact label="Company" value={t.organization.name} />
              {t.organization.phone && <Fact label="Phone" value={<a href={`tel:${t.organization.phone}`} className="inline-flex items-center gap-1 text-coral-600"><Phone className="size-4" />{formatPhone(t.organization.phone)}</a>} />}
              {t.organization.email && <Fact label="Email" value={<a href={`mailto:${t.organization.email}`} className="inline-flex items-center gap-1 text-coral-600"><Mail className="size-4" />{t.organization.email}</a>} />}
              {t.organization.address && <Fact label="Office" value={t.organization.address} />}
            </div>
          </Panel>

          <form action={signOutAction}>
            <button className="flex w-full items-center justify-center gap-2 rounded-full bg-danger-50 py-3 font-medium text-danger-600 hover:bg-danger-50/70"><LogOut className="size-5" /> Sign out</button>
          </form>
        </div>
        <div className="space-y-4">
          <Panel title="Change password">
            <div className="mb-3 flex items-center gap-2 text-sm text-muted"><ShieldCheck className="size-4 text-success-600" /> Keep your account safe. Don&apos;t share your password.</div>
            <PasswordForm action={changePasswordAction} />
          </Panel>
          <Panel title="Notifications">
            <PreferencesForm action={savePreferencesAction} prefs={prefs} />
          </Panel>
        </div>
      </div>
    </PortalScreen>
  );
}

function Row({ href, icon, tone, label }: { href: string; icon: typeof Bell; tone: Tone; label: string }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 rounded-2xl p-2 hover:bg-lavender-100/70">
        <IconTile icon={icon} tone={tone} size="sm" />
        <span className="flex-1 text-[15px] font-medium text-navy-900">{label}</span>
        <ChevronRight className="size-5 text-muted" />
      </Link>
    </li>
  );
}
