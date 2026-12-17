import Link from "next/link";
import { Check, SlidersHorizontal, UserPlus, Users } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { HouseMark } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, Fab, SearchBox, SeeMore } from "@/components/ui/misc";
import { PillTabs } from "@/components/ui/tabs";
import { formatDate, formatRWF } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { requireActor } from "@/server/auth/current";
import { listTenants, type RentState, type TenantTab } from "@/server/services/tenants";

export const metadata = { title: "Tenants" };

type Search = { tab?: string; q?: string; all?: string };
const MOBILE_PAGE = 6;

export default async function TenantsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const actor = await requireActor("tenants.view");
  const sp = await searchParams;
  const tab: TenantTab = sp.tab === "active" || sp.tab === "new" ? sp.tab : "all";
  const { tenants, counts } = await listTenants(actor, { tab, q: sp.q?.trim() || undefined });
  const canAdd = actor.permissions.has("tenants.manage");
  const href = (t: TenantTab) => `/tenants${t === "all" ? "" : `?tab=${t}`}`;
  const tabs = [
    { label: "All", href: href("all"), active: tab === "all", count: counts.all },
    { label: "Active", href: href("active"), active: tab === "active", count: counts.active },
    { label: "New", href: href("new"), active: tab === "new", count: counts.new },
  ];
  const heading = tab === "active" ? "Active Tenants" : tab === "new" ? "New Tenants" : "All Tenants";
  const rows = sp.all ? tenants : tenants.slice(0, MOBILE_PAGE);
  const empty = (
    <EmptyState
      icon={Users}
      title={counts.all === 0 ? "No tenants yet" : "No tenants match"}
      body={counts.all === 0 ? "Register a tenant and assign them a unit to start their lease." : tab === "new" ? "Nobody was added in the last 30 days." : "Try another search."}
      action={counts.all === 0 && canAdd && <ButtonLink href="/tenants/new" icon={<UserPlus className="size-5" />}>Add Tenant</ButtonLink>}
    />
  );

  return (
    <Screen
      title="Tenants"
      subtitle="Everyone renting from you, and where their rent stands."
      tabs={tabs}
      actions={canAdd && <ButtonLink href="/tenants/new" icon={<UserPlus className="size-5" />}>Add Tenant</ButtonLink>}
    >
      {/* ── Phone (mockup 6) ── */}
      <div className="lg:hidden">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <HouseMark className="size-8 text-coral-500" />
            <div>
              <p className="text-xl leading-tight font-semibold text-navy-900">Ituze</p>
              <p className="text-muted">Tenant Management</p>
            </div>
          </div>
          <details className="relative">
            <summary className="list-none rounded-full p-2 hover:bg-lavender-100" aria-label="Search tenants"><SlidersHorizontal className="size-6 text-navy-900" /></summary>
            <div className="absolute right-0 z-20 mt-2 w-72 rounded-3xl bg-white p-4 shadow-card">
              <SearchBox q={sp.q} placeholder="Name, phone or code" hidden={{ tab: tab === "all" ? undefined : tab }} />
            </div>
          </details>
        </div>
        <h2 className="mt-5 text-[22px] font-semibold text-navy-900">{heading}</h2>
        <p className="text-muted">{tenants.length} {tenants.length === 1 ? "Tenant" : "Tenants"}</p>
        <div className="mt-5">
          {tenants.length === 0 ? empty : (
            <ul className="space-y-3">
              {rows.map((t) => (
                <li key={t.id}>
                  <Link href={`/tenants/${t.id}`} className="flex items-center gap-3 rounded-3xl bg-white/85 p-3 shadow-card transition-opacity active:opacity-80">
                    <Avatar name={t.fullName} src={t.photoUrl} size={52} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-semibold text-navy-900">{t.fullName}</span>
                      {t.lease ? (
                        <span className="flex text-sm text-muted"><span className="truncate">{t.lease.property.name}</span><span className="shrink-0">&nbsp;· Unit {t.lease.unit.name}</span></span>
                      ) : <span className="block text-sm text-muted">No unit assigned</span>}
                    </span>
                    <RentCell rent={t.rent} rentAmount={t.lease?.rentAmount} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {tenants.length > MOBILE_PAGE && !sp.all && (
            <div className="mt-6"><SeeMore href={`/tenants?${new URLSearchParams({ ...(tab !== "all" ? { tab } : {}), ...(sp.q ? { q: sp.q } : {}), all: "1" })}`} /></div>
          )}
        </div>
        {canAdd && <Fab href="/tenants/new" label="Add tenant" icon={UserPlus} />}
      </div>

      {/* ── Desktop ── */}
      <div className="hidden lg:block">
        <div className="mb-6 flex items-center justify-between gap-4">
          <PillTabs items={tabs} />
          <SearchBox q={sp.q} placeholder="Search name, phone or code..." hidden={{ tab: tab === "all" ? undefined : tab }} />
        </div>
        {tenants.length === 0 ? empty : (
          <Card>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted">
                  <th className="pb-3 font-normal">Tenant</th>
                  <th className="pb-3 font-normal">Phone</th>
                  <th className="pb-3 font-normal">Property · Unit</th>
                  <th className="pb-3 font-normal">Rent / month</th>
                  <th className="pb-3 font-normal">Rent status</th>
                  <th className="pb-3 font-normal">Lease ends</th>
                  <th className="pb-3 font-normal">Status</th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((t) => (
                  <tr key={t.id} className="border-t border-lavender-200">
                    <td className="py-3">
                      <Link href={`/tenants/${t.id}`} className="flex items-center gap-3 hover:opacity-80">
                        <Avatar name={t.fullName} src={t.photoUrl} size={40} />
                        <span><span className="block font-semibold text-navy-900">{t.fullName}</span><span className="block text-xs text-muted">{t.code}</span></span>
                      </Link>
                    </td>
                    <td className="py-3 text-muted">{formatPhone(t.phone)}</td>
                    <td className="py-3 text-navy-900">{t.lease ? `${t.lease.property.name} · ${t.lease.unit.name}` : <span className="text-muted">—</span>}</td>
                    <td className="py-3 font-medium text-navy-900">{t.lease ? formatRWF(t.lease.rentAmount) : "—"}</td>
                    <td className="py-3"><RentBadge rent={t.rent} /></td>
                    <td className="py-3 text-muted">{t.lease ? formatDate(t.lease.endDate) : "—"}</td>
                    <td className="py-3"><StatusBadge status={t.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </Screen>
  );
}

function RentCell({ rent, rentAmount }: { rent: RentState; rentAmount?: number }) {
  if (rent.kind === "paid") return <Badge tone="green" className="px-3 py-1.5 text-sm">Paid <Check className="size-4" /></Badge>;
  if (rent.kind === "no_lease") return <Badge tone="violet">Prospect</Badge>;
  const amount = rent.amount || rentAmount || 0;
  const label = rent.kind === "overdue" ? `Overdue ${rent.days} ${rent.days === 1 ? "day" : "days"}` : rent.kind === "due_today" ? "Due Today" : `Due in ${rent.days} ${rent.days === 1 ? "day" : "days"}`;
  const red = rent.kind !== "due_in";
  return (
    <span className="shrink-0 text-right">
      <span className="block text-lg font-semibold text-navy-900">{formatRWF(amount)}</span>
      <span className={red ? "block text-sm font-medium text-danger-600" : "block text-sm text-muted"}>{label}</span>
    </span>
  );
}

function RentBadge({ rent }: { rent: RentState }) {
  switch (rent.kind) {
    case "paid": return <Badge tone="green">Paid <Check className="size-3.5" /></Badge>;
    case "no_lease": return <span className="text-muted">—</span>;
    case "overdue": return <Badge tone="red">{formatRWF(rent.amount)} · {rent.days}d late</Badge>;
    case "due_today": return <Badge tone="red">{formatRWF(rent.amount)} · due today</Badge>;
    case "due_in": return <Badge tone="amber">{formatRWF(rent.amount)} · in {rent.days}d</Badge>;
  }
}
