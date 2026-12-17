import Link from "next/link";
import { Bell, Building2, CreditCard, FileText, Home, Lock, LogOut, Mail, MapPin, Pencil, Phone, Plus, Shield, Store, User, Users } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { MemberStatus, RoleBadge } from "@/components/team/bits";
import { SettingsLink, SettingsTabs } from "@/components/settings/bits";
import { signOutAction } from "@/app/(auth)/actions";
import { formatPhone } from "@/lib/phone";
import { requireActor } from "@/server/auth/current";
import { getAccount } from "@/server/services/settings";
import { listTeam } from "@/server/services/team";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const actor = await requireActor();
  const can = (p: Parameters<typeof actor.permissions.has>[0]) => actor.permissions.has(p);
  const [{ user, roleName, org }, team] = await Promise.all([getAccount(actor), can("team.view") ? listTeam(actor) : null]);
  const place = [org.city, org.country].filter(Boolean).join(", ");

  const rows = [
    { href: "/settings/profile", icon: User, tone: "violet" as const, title: "Account Settings", caption: "Manage profile, email and password" },
    { href: "/settings/organization", icon: Home, tone: "green" as const, title: "Property Preferences", caption: "Organization details and rent rules" },
    { href: "/settings/notifications", icon: Bell, tone: "amber" as const, title: "Notifications", caption: "Choose what updates you receive" },
    { href: "/settings/payments", icon: CreditCard, tone: "coral" as const, title: "Payment Methods", caption: "MoMo and bank details for rent" },
    ...(team ? [{ href: "/team", icon: Users, tone: "blue" as const, title: "Team Access", caption: "Invite and manage team members" }] : []),
    { href: "/settings/security", icon: Lock, tone: "navy" as const, title: "Security", caption: "Password, devices and sign-in activity" },
    { href: "/settings/legal", icon: FileText, tone: "lavender" as const, title: "Legal & Policies", caption: "How Ituze keeps your data" },
  ];

  return (
    <Screen title="Settings" subtitle="Manage your account, team, and system preferences.">
      {/* ── Phone (mockup 16) ── */}
      <div className="lg:hidden">
        <Link href="/settings/profile" className="flex items-center gap-5">
          <Avatar name={user.fullName} src={user.avatarUrl} size={104} />
          <span className="min-w-0"><span className="block text-2xl font-semibold text-navy-900">{user.fullName}</span><span className="mt-1 flex items-center gap-2 text-muted"><Home className="size-4" />{roleName}</span></span>
        </Link>
        <div className="mt-6 space-y-3">{rows.map((r) => <SettingsLink key={r.href} {...r} />)}</div>
        <form action={signOutAction} className="mt-6">
          <button className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-danger-600 text-danger-600"><LogOut className="size-5" />Sign out</button>
        </form>
      </div>

      {/* ── Desktop (mockup 24) ── */}
      <div className="hidden lg:block">
        <div className="mb-6"><SettingsTabs active="general" team={!!team} /></div>
        <div className="grid items-start gap-6 xl:grid-cols-[340px_1fr]">
          <div className="space-y-6">
            <Card>
              <CardHeader title="My Profile" action={<Link href="/settings/profile" aria-label="Edit profile" className="text-navy-700 hover:text-coral-600"><Pencil className="size-5" /></Link>} />
              <div className="flex flex-col items-center text-center">
                <Avatar name={user.fullName} src={user.avatarUrl} size={112} />
                <p className="mt-3 text-xl font-semibold text-navy-900">{user.fullName}</p>
                <p className="text-sm text-muted">{roleName}</p>
              </div>
              <ul className="mt-5 space-y-2 text-sm">
                <Line icon={Mail}>{user.email}</Line>
                <Line icon={Phone}>{user.phone ? formatPhone(user.phone) : <Link href="/settings/profile" className="text-coral-600">Add your phone</Link>}</Line>
                {place && <Line icon={MapPin}>{place}</Line>}
              </ul>
            </Card>
            <Card>
              <CardHeader title="Organization Details" action={can("org.manage") && <Link href="/settings/organization" aria-label="Edit organization" className="text-navy-700 hover:text-coral-600"><Pencil className="size-5" /></Link>} />
              <ul className="space-y-2 text-sm">
                <Line icon={Building2}>{org.name}</Line>
                <Line icon={Store}>{org.businessType ?? "Business type not set"}</Line>
                <Line icon={MapPin}>{[org.address, org.sector, org.district, org.city].filter(Boolean).join(", ") || "Address not set"}</Line>
              </ul>
              {can("org.manage") && <ButtonLink href="/settings/organization" variant="outline" className="mt-5 w-full">Update Details</ButtonLink>}
            </Card>
          </div>
          <div className="min-w-0 space-y-6">
            {team && (
              <Card>
                <CardHeader title={`Team Members (${team.members.length})`} action={can("team.manage") && <ButtonLink href="/team/invite" size="sm" icon={<Plus className="size-4" />}>Add Member</ButtonLink>} />
                <ul className="space-y-2">
                  {team.members.slice(0, 6).map((m) => (
                    <li key={m.id}>
                      <Link href={`/team/${m.id}`} className="grid grid-cols-[1fr_auto_6rem] items-center gap-4 rounded-2xl bg-white/70 px-3 py-2.5 hover:bg-white">
                        <span className="flex min-w-0 items-center gap-3"><Avatar name={m.user.fullName} src={m.user.avatarUrl} size={40} round /><span className="min-w-0"><span className="block truncate font-medium text-navy-900">{m.user.fullName}</span><span className="block truncate text-xs text-muted">{m.user.email}</span></span></span>
                        <RoleBadge name={m.role.name} />
                        <MemberStatus status={m.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
                {team.members.length > 6 && <Link href="/team" className="mt-3 inline-block text-sm text-coral-600">See all {team.members.length} →</Link>}
              </Card>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              {can("roles.manage") && <SettingsLink card href="/team/roles" icon={Shield} tone="violet" title="Roles & Permissions" caption="Manage roles and what each user can do." />}
              <SettingsLink card href="/settings/security" icon={Lock} tone="navy" title="Security" caption="Password, signed-in devices and login activity." />
              <SettingsLink card href="/settings/notifications" icon={Bell} tone="amber" title="Notification Preferences" caption="Choose what updates you want to receive." />
              <SettingsLink card href="/settings/payments" icon={CreditCard} tone="coral" title="Payment Settings" caption="How tenants pay you; printed on receipts." />
              <SettingsLink card href="/settings/organization" icon={Home} tone="green" title="Property Preferences" caption="Organization details and rent rules." />
              <SettingsLink card href="/settings/legal" icon={FileText} tone="lavender" title="Legal & Policies" caption="How Ituze keeps your data." />
            </div>
          </div>
        </div>
      </div>
    </Screen>
  );
}

function Line({ icon: Icon, children }: { icon: typeof Mail; children: React.ReactNode }) {
  return <li className="flex items-center gap-3 rounded-2xl bg-lavender-100/80 px-4 py-2.5 text-navy-900"><Icon className="size-4 shrink-0 text-navy-700" /><span className="min-w-0 truncate">{children}</span></li>;
}
