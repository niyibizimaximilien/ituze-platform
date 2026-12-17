import Link from "next/link";
import { ChevronRight, Users } from "lucide-react";
import { Pager, PersonStatusBadge } from "@/components/admin/bits";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { EmptyState, SearchBox } from "@/components/ui/misc";
import { PillTabs } from "@/components/ui/tabs";
import { timeAgo } from "@/lib/format";
import { requirePlatformAdmin } from "@/server/auth/current";
import { listUsers, type UserFilter } from "@/server/services/platform";

export const metadata = { title: "People" };

const FILTERS: { key: UserFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "staff", label: "Staff" },
  { key: "tenants", label: "Tenants" },
  { key: "suspended", label: "Suspended" },
  { key: "admins", label: "Platform admins" },
];

type Row = Awaited<ReturnType<typeof listUsers>>["rows"][number];

function where(u: Row) {
  if (!u.memberships.length) return u.isPlatformAdmin ? "Platform only" : "No organization";
  const first = u.memberships[0];
  const more = u.memberships.length - 1;
  return `${first.role.name} · ${first.organization.name}${more > 0 ? ` +${more}` : ""}`;
}

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string; filter?: string; page?: string }> }) {
  const admin = await requirePlatformAdmin();
  const sp = await searchParams;
  const filter = (FILTERS.some((f) => f.key === sp.filter) ? sp.filter : "all") as UserFilter;
  const q = sp.q?.slice(0, 100);
  const r = await listUsers(admin, { q, filter, page: Number(sp.page) || 1 });
  const tabHref = (f: UserFilter) => `/admin/users?${new URLSearchParams({ ...(f !== "all" ? { filter: f } : {}), ...(q ? { q } : {}) })}`;
  const tabs = FILTERS.map((f) => ({ label: f.label, href: tabHref(f.key), active: filter === f.key, count: r.tabs[f.key] }));
  const empty = <EmptyState icon={Users} title={q ? "Nobody matches" : "Nobody here"} body={q ? `Nothing found for "${q}". Try a name, an email or a phone number.` : undefined} />;
  const params = { q, filter: filter !== "all" ? filter : undefined };

  return (
    <Screen title="People" subtitle={`${r.tabs.all} accounts across every organization · suspend or reactivate from a person's page`} home="/admin" mobileSearch={false}
      tabs={[tabs[0], tabs[1], tabs[3]]}>
      {/* ── Phone ── */}
      <div className="lg:hidden">
        <SearchBox q={q} placeholder="Name, email or phone" hidden={{ filter: params.filter }} />
        <div className="mt-3 -mx-1 overflow-x-auto px-1 scrollbar-none"><PillTabs items={[tabs[2], tabs[4]].map((t) => ({ ...t, label: t.label }))} /></div>
        <p className="mt-3 mb-2 px-1 text-sm text-muted">{r.total} {r.total === 1 ? "person" : "people"}</p>
        {r.rows.length === 0 ? empty : (
          <ul className="space-y-3">
            {r.rows.map((u) => (
              <li key={u.id}>
                <Link href={`/admin/users/${u.id}`} className="flex items-center gap-3 rounded-3xl bg-white/85 px-4 py-3.5 shadow-card">
                  <Avatar name={u.fullName} src={u.avatarUrl} size={46} round />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-semibold text-navy-900">{u.fullName}</span>
                    <span className="block truncate text-sm text-muted">{where(u)}</span>
                    <span className="mt-1 block"><PersonStatusBadge suspended={!!u.suspendedAt} admin={u.isPlatformAdmin} inactive={!u.isActive} /></span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-subtle" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Pager page={r.page} pages={r.pages} base="/admin/users" params={params} />
      </div>

      {/* ── Desktop ── */}
      <div className="hidden lg:block">
        <div className="mb-5 flex items-center justify-between gap-4">
          <PillTabs items={tabs} />
          <SearchBox q={q} placeholder="Name, email or phone" hidden={{ filter: params.filter }} />
        </div>
        <Card>
          {r.rows.length === 0 ? empty : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-muted [&>th]:pr-3 [&>th]:pb-3 [&>th]:font-normal"><th>Person</th><th>Phone</th><th>Organizations and roles</th><th>Last sign-in</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {r.rows.map((u) => (
                    <tr key={u.id} className="border-t border-lavender-200 [&>td]:py-3 [&>td]:pr-3">
                      <td>
                        <Link href={`/admin/users/${u.id}`} className="flex items-center gap-3 hover:opacity-80">
                          <Avatar name={u.fullName} src={u.avatarUrl} size={40} round />
                          <span className="min-w-0"><span className="block font-medium text-navy-900">{u.fullName}</span><span className="block truncate text-xs text-muted">{u.email.endsWith(".invalid") ? "Signs in by phone" : u.email}</span></span>
                        </Link>
                      </td>
                      <td className="whitespace-nowrap text-navy-900">{u.phone ?? "—"}</td>
                      <td>
                        {u.memberships.length === 0 ? <span className="text-muted">{u.isPlatformAdmin ? "Platform only" : "None"}</span> : (
                          <ul className="space-y-0.5">
                            {u.memberships.slice(0, 3).map((m) => (
                              <li key={m.organization.id} className="text-navy-900">
                                <Link href={`/admin/organizations/${m.organization.id}`} className="hover:text-coral-600">{m.organization.name}</Link>
                                <span className="text-muted"> · {m.role.name}{m.organization.status === "SUSPENDED" ? " · org suspended" : ""}</span>
                              </li>
                            ))}
                            {u.memberships.length > 3 && <li className="text-xs text-muted">+{u.memberships.length - 3} more</li>}
                          </ul>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-muted">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : "Never"}</td>
                      <td><PersonStatusBadge suspended={!!u.suspendedAt} admin={u.isPlatformAdmin} inactive={!u.isActive} /></td>
                      <td className="text-right"><Link href={`/admin/users/${u.id}`} className="whitespace-nowrap text-coral-600">Open →</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pager page={r.page} pages={r.pages} base="/admin/users" params={params} />
        </Card>
      </div>
    </Screen>
  );
}
