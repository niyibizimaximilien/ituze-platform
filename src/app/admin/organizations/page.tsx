import Link from "next/link";
import { Building2, ChevronRight } from "lucide-react";
import { OrgStatusBadge, Pager } from "@/components/admin/bits";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { EmptyState, SearchBox } from "@/components/ui/misc";
import { PillTabs } from "@/components/ui/tabs";
import { formatDate, timeAgo } from "@/lib/format";
import { requirePlatformAdmin } from "@/server/auth/current";
import { listOrganizations, type OrgFilter } from "@/server/services/platform";

export const metadata = { title: "Organizations" };

const FILTERS: { key: OrgFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "suspended", label: "Suspended" },
  { key: "sample", label: "Sample" },
];

export default async function AdminOrganizationsPage({ searchParams }: { searchParams: Promise<{ q?: string; filter?: string; page?: string }> }) {
  const admin = await requirePlatformAdmin();
  const sp = await searchParams;
  const filter = (FILTERS.some((f) => f.key === sp.filter) ? sp.filter : "all") as OrgFilter;
  const q = sp.q?.slice(0, 100);
  const r = await listOrganizations(admin, { q, filter, page: Number(sp.page) || 1 });
  const tabHref = (f: OrgFilter) => `/admin/organizations?${new URLSearchParams({ ...(f !== "all" ? { filter: f } : {}), ...(q ? { q } : {}) })}`;
  const tabs = FILTERS.filter((f) => f.key !== "sample" || r.tabs.sample > 0).map((f) => ({ label: f.label, href: tabHref(f.key), active: filter === f.key, count: r.tabs[f.key] }));
  const empty = (
    <EmptyState icon={Building2} title={q ? "No organization matches" : "No organizations here"} body={q ? `Nothing found for "${q}". Try a name, an email or a phone number.` : "Organizations appear here as soon as an owner signs up."} />
  );

  return (
    <Screen title="Organizations" subtitle={`${r.tabs.all} on the platform · suspend or reactivate from an organization's page`} home="/admin" mobileSearch={false} tabs={tabs.slice(0, 3)}>
      {/* ── Phone ── */}
      <div className="lg:hidden">
        <SearchBox q={q} placeholder="Name, owner email or phone" hidden={{ filter: filter !== "all" ? filter : undefined }} />
        <p className="mt-4 mb-2 px-1 text-sm text-muted">{r.total} organization{r.total === 1 ? "" : "s"}</p>
        {r.rows.length === 0 ? empty : (
          <ul className="space-y-3">
            {r.rows.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/organizations/${o.id}`} className="block rounded-3xl bg-white/85 px-4 py-3.5 shadow-card">
                  <div className="flex items-center gap-3">
                    <Avatar name={o.name} size={46} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[17px] font-semibold text-navy-900">{o.name}</p>
                      <p className="truncate text-sm text-muted">{o.owner ? o.owner.fullName : "No owner"}{o.city ? ` · ${o.city}` : ""}</p>
                    </div>
                    <ChevronRight className="size-5 shrink-0 text-subtle" />
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-lavender-200 pt-2.5 text-sm">
                    <span className="text-navy-700">{o._count.properties} prop. · {o._count.units} units · {o._count.tenants} tenants</span>
                    <OrgStatusBadge status={o.status} sample={o.isSample} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Pager page={r.page} pages={r.pages} base="/admin/organizations" params={{ q, filter: filter !== "all" ? filter : undefined }} />
      </div>

      {/* ── Desktop ── */}
      <div className="hidden lg:block">
        <div className="mb-5 flex items-center justify-between gap-4">
          <PillTabs items={tabs} />
          <SearchBox q={q} placeholder="Name, owner email or phone" hidden={{ filter: filter !== "all" ? filter : undefined }} />
        </div>
        <Card>
          {r.rows.length === 0 ? empty : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted [&>th]:pr-3 [&>th]:pb-3 [&>th]:font-normal">
                    <th>Organization</th><th>Owner</th><th className="text-right">Staff</th><th className="text-right">Properties</th><th className="text-right">Units</th><th className="text-right">Tenants</th><th>Owner last sign-in</th><th>Joined</th><th>Status</th><th />
                  </tr>
                </thead>
                <tbody>
                  {r.rows.map((o) => (
                    <tr key={o.id} className="border-t border-lavender-200 [&>td]:py-3 [&>td]:pr-3">
                      <td>
                        <Link href={`/admin/organizations/${o.id}`} className="flex items-center gap-3 hover:opacity-80">
                          <Avatar name={o.name} size={40} />
                          <span className="min-w-0"><span className="block font-medium text-navy-900">{o.name}</span><span className="block text-xs text-muted">{[o.city, o.phone].filter(Boolean).join(" · ") || "—"}</span></span>
                        </Link>
                      </td>
                      <td>{o.owner ? <><span className="block text-navy-900">{o.owner.fullName}</span><span className="block text-xs text-muted">{o.owner.email}</span></> : <span className="text-muted">—</span>}</td>
                      <td className="text-right text-navy-900">{o.staff}</td>
                      <td className="text-right text-navy-900">{o._count.properties}</td>
                      <td className="text-right text-navy-900">{o._count.units}</td>
                      <td className="text-right text-navy-900">{o._count.tenants}</td>
                      <td className="whitespace-nowrap text-muted">{o.owner?.lastLoginAt ? timeAgo(o.owner.lastLoginAt) : "Never"}</td>
                      <td className="whitespace-nowrap text-muted">{formatDate(o.createdAt)}</td>
                      <td><OrgStatusBadge status={o.status} sample={o.isSample} /></td>
                      <td className="text-right"><Link href={`/admin/organizations/${o.id}`} className="whitespace-nowrap text-coral-600">Open →</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pager page={r.page} pages={r.pages} base="/admin/organizations" params={{ q, filter: filter !== "all" ? filter : undefined }} />
        </Card>
      </div>
    </Screen>
  );
}
