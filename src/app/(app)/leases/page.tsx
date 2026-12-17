import Link from "next/link";
import { ArrowRight, CalendarClock, CalendarSync, FilePlus2, FileText, RefreshCw, X } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";
import { EmptyState, Fab, SearchBox, SeeMore } from "@/components/ui/misc";
import { PillTabs } from "@/components/ui/tabs";
import { PropertyThumb } from "@/components/property/property-thumb";
import { daysBetween, kigaliToday } from "@/lib/dates";
import { formatDate, formatRWF } from "@/lib/format";
import { requireActor } from "@/server/auth/current";
import { listLeases, type LeaseTab } from "@/server/services/leases";

export const metadata = { title: "Lease Management" };

type Search = { tab?: string; q?: string; all?: string };
const TABS: LeaseTab[] = ["all", "active", "expiring", "renewal", "pending", "ended"];
const MOBILE_PAGE = 6;

export default async function LeasesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const actor = await requireActor("leases.view");
  const sp = await searchParams;
  const tab: LeaseTab = TABS.includes(sp.tab as LeaseTab) ? (sp.tab as LeaseTab) : "all";
  const q = sp.q?.trim() || undefined;
  const [{ leases, counts }, renewal] = await Promise.all([
    listLeases(actor, { tab, q }),
    listLeases(actor, { tab: "renewal" }),
  ]);
  const canCreate = actor.permissions.has("leases.manage");
  const today = kigaliToday();
  const href = (t: LeaseTab) => `/leases${t === "all" ? "" : `?tab=${t}`}`;
  const desktopTabs = [
    { label: "All Leases", href: href("all"), active: tab === "all" },
    { label: "Active", href: href("active"), active: tab === "active", count: counts.active },
    { label: "Expiring Soon", href: href("expiring"), active: tab === "expiring", count: counts.expiring },
    { label: "Renewal", href: href("renewal"), active: tab === "renewal", count: counts.renewal },
    ...(counts.pending ? [{ label: "Pending Approval", href: href("pending"), active: tab === "pending", count: counts.pending }] : []),
    { label: "Ended", href: href("ended"), active: tab === "ended" },
  ];
  const phoneTabs = [
    { label: "All", href: href("all"), active: tab === "all" },
    { label: "Active", href: href("active"), active: tab === "active" },
    { label: "Ending Soon", href: href("expiring"), active: tab === "expiring" },
  ];
  const heading = { all: "All Leases", active: "Active Leases", expiring: "Ending Soon", renewal: "Due for Renewal", pending: "Pending Approval", ended: "Ended Leases" }[tab];
  const rows = sp.all ? leases : leases.slice(0, MOBILE_PAGE);
  const createBtn = canCreate && <ButtonLink href="/leases/new" icon={<FilePlus2 className="size-5" />}>Create Lease</ButtonLink>;
  const empty = (
    <EmptyState
      icon={FileText}
      title={q ? "No leases match" : tab === "all" ? "No leases yet" : `No ${heading.toLowerCase()}`}
      body={tab === "all" && !q ? "Create a lease for a tenant and a vacant unit to start their rent schedule." : q ? "Try another search." : "Nothing here right now."}
      action={tab === "all" && !q && createBtn}
    />
  );

  return (
    <Screen title="Lease Management" mobileTitle="Leases" subtitle="Create, track, and manage all your rental leases in one place." tabs={phoneTabs} actions={createBtn}>
      {/* ── Phone (mockup 11) ── */}
      <div className="lg:hidden">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <FileText className="size-10 text-coral-500" strokeWidth={1.5} />
            <div>
              <p className="text-xl leading-tight font-semibold text-navy-900">Ituze</p>
              <p className="text-muted">Lease Management</p>
            </div>
          </div>
          <details className="relative">
            <summary className="list-none rounded-full p-2 hover:bg-lavender-100" aria-label="Filter leases"><svg viewBox="0 0 24 24" className="size-6 text-navy-900" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg></summary>
            <div className="absolute right-0 z-20 mt-2 w-72 space-y-3 rounded-3xl bg-white p-4 shadow-card">
              <SearchBox q={sp.q} placeholder="Tenant, unit or code" hidden={{ tab: tab === "all" ? undefined : tab }} />
              <div className="flex flex-wrap gap-2 text-sm">
                {(["renewal", "pending", "ended"] as LeaseTab[]).map((t) => (
                  <Link key={t} href={href(t)} className="rounded-full bg-lavender-100 px-3 py-1.5 text-navy-900">{{ renewal: "Renewal", pending: "Pending", ended: "Ended" }[t as "renewal"]}</Link>
                ))}
              </div>
            </div>
          </details>
        </div>
        <h2 className="mt-6 text-[22px] font-semibold text-navy-900">{heading}</h2>
        <p className="text-lg text-muted">{leases.length} {leases.length === 1 ? "Lease" : "Leases"}</p>
        <div className="mt-5">
          {leases.length === 0 ? empty : (
            <ul className="space-y-3">
              {rows.map((l) => {
                const ended = ["EXPIRED", "TERMINATED", "RENEWED"].includes(l.status);
                const renew = l.display === "EXPIRING_SOON" || l.display === "RENEWAL_DUE";
                return (
                  <li key={l.id}>
                    <Link href={`/leases/${l.id}`} className="flex items-center gap-3 rounded-3xl bg-white/85 p-3 shadow-card transition-opacity active:opacity-80">
                      <Avatar name={l.tenant.fullName} src={l.tenant.photoUrl} size={52} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-lg font-semibold text-navy-900">{l.tenant.fullName}</span>
                        <span className="flex text-[15px] text-muted"><span className="truncate">{l.property.name}</span><span className="shrink-0">&nbsp;· Unit {l.unit.name}</span></span>
                      </span>
                      <span className="shrink-0 text-right">
                        {renew ? <Badge tone="amber" className="text-sm">Renew</Badge> : <StatusBadge status={l.display} className="text-sm" />}
                        <span className="mt-1 block text-sm whitespace-nowrap text-muted">
                          {ended ? `Ended ${formatDate(l.endDate)}` : renew ? `Ends ${formatDate(l.endDate)}` : <span className="text-lg font-semibold text-navy-900">{formatRWF(l.rentAmount)}/mo</span>}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {leases.length > MOBILE_PAGE && !sp.all && (
            <div className="mt-6"><SeeMore href={`/leases?${new URLSearchParams({ ...(tab !== "all" ? { tab } : {}), ...(q ? { q } : {}), all: "1" })}`} /></div>
          )}
        </div>
        {canCreate && <Fab href="/leases/new" label="Create lease" icon={FilePlus2} />}
      </div>

      {/* ── Desktop (mockup 25) ── */}
      <div className="hidden lg:block">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <Kpi icon={FileText} tone="violet" value={counts.active} label="Active Leases" caption="Running now" href={href("active")} />
          <Kpi icon={CalendarClock} tone="coral" value={counts.expiring} label="Expiring Soon" caption="Next 30 days" captionClass="text-coral-600" href={href("expiring")} />
          <Kpi icon={RefreshCw} tone="blue" value={counts.renewal} label="Pending Renewal" caption={counts.renewal ? "Action required" : "Nothing due"} captionClass={counts.renewal ? "text-coral-600" : undefined} href={href("renewal")} />
          <Kpi icon={X} tone="lavender" value={counts.terminatedThisYear} label="Terminated" caption="This year" href={href("ended")} />
        </div>
        <div className="mt-6 grid gap-6 2xl:grid-cols-[1fr_340px]">
          <Card className="min-w-0">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <PillTabs items={desktopTabs} />
              <SearchBox q={sp.q} placeholder="Search tenant, unit, code..." hidden={{ tab: tab === "all" ? undefined : tab }} />
            </div>
            {leases.length === 0 ? empty : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-muted">
                      <th className="pb-3 font-normal">Tenant</th>
                      <th className="pb-3 font-normal">Property / Unit</th>
                      <th className="pb-3 font-normal">Lease Period</th>
                      <th className="pb-3 font-normal">Monthly Rent</th>
                      <th className="pb-3 font-normal">Status</th>
                      <th className="pb-3" />
                    </tr>
                  </thead>
                  <tbody>
                    {leases.map((l) => (
                      <tr key={l.id} className="border-t border-lavender-200">
                        <td className="py-3">
                          <Link href={`/tenants/${l.tenant.id}`} className="flex items-center gap-3 hover:opacity-80">
                            <Avatar name={l.tenant.fullName} src={l.tenant.photoUrl} size={40} />
                            <span><span className="block font-semibold text-navy-900">{l.tenant.fullName}</span><span className="block text-xs text-muted">{l.code} · {l.occupants} {l.occupants === 1 ? "occupant" : "occupants"}</span></span>
                          </Link>
                        </td>
                        <td className="py-3">
                          <Link href={`/units/${l.unit.id}`} className="flex items-center gap-3 hover:opacity-80">
                            <PropertyThumb name={l.property.name} src={l.property.coverImageUrl} size={40} className="rounded-xl" />
                            <span><span className="block font-medium text-navy-900">{l.property.name}</span><span className="block text-xs text-muted">Unit {l.unit.name}</span></span>
                          </Link>
                        </td>
                        <td className="py-3 whitespace-nowrap text-navy-900">{formatDate(l.startDate)}<span className="block text-muted">– {formatDate(l.endDate)}</span></td>
                        <td className="py-3 font-semibold whitespace-nowrap text-navy-900">{formatRWF(l.rentAmount)}</td>
                        <td className="py-3"><StatusBadge status={l.display} /></td>
                        <td className="py-3 text-right"><Link href={`/leases/${l.id}`} className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-coral-600 hover:bg-coral-50">Open <ArrowRight className="size-4" /></Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="grid content-start items-start gap-6 xl:grid-cols-2 2xl:grid-cols-1">
            <Card>
              <CardHeader title="Leases Expiring Soon" action={renewal.leases.length > 0 && <SeeMore href={href("renewal")}>See All</SeeMore>} />
              {renewal.leases.length === 0 ? <p className="py-4 text-sm text-muted">No lease ends in the next 60 days.</p> : (
                <ul className="divide-y divide-lavender-200">
                  {renewal.leases.slice(0, 5).map((l) => {
                    const d = daysBetween(today, l.endDate);
                    return (
                      <li key={l.id}>
                        <Link href={`/leases/${l.id}`} className="flex items-center gap-3 py-3 hover:opacity-80">
                          <Avatar name={l.tenant.fullName} src={l.tenant.photoUrl} size={40} round />
                          <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-navy-900">{l.tenant.fullName}</span><span className="block truncate text-xs text-muted">{l.property.name} · {l.unit.name}</span></span>
                          <span className="text-right text-xs text-muted">{formatDate(l.endDate)}<Badge tone={d <= 30 ? "red" : "coral"} className="mt-1 block">{d} {d === 1 ? "day" : "days"}</Badge></span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
            <Link href={href("renewal")} className="flex items-center gap-4 rounded-[1.75rem] bg-white/70 p-5 shadow-card hover:bg-white">
              <IconTile icon={CalendarSync} tone="coral" size="lg" />
              <span className="min-w-0 flex-1"><span className="block text-lg font-semibold text-navy-900">Lease Renewals</span><span className="block text-sm text-muted">{counts.renewal} {counts.renewal === 1 ? "lease is" : "leases are"} ready for renewal.</span></span>
              <span className="inline-flex size-9 items-center justify-center rounded-xl bg-coral-500 text-white"><ArrowRight className="size-5" /></span>
            </Link>
            {counts.pending > 0 && (
              <Link href={href("pending")} className="block rounded-[1.75rem] bg-violet-50 p-5 text-violet-600 hover:opacity-90">
                <b>{counts.pending}</b> {counts.pending === 1 ? "lease is" : "leases are"} waiting for approval.
              </Link>
            )}
          </div>
        </div>
      </div>
    </Screen>
  );
}

function Kpi({ icon, tone, value, label, caption, captionClass, href }: { icon: typeof FileText; tone: "violet" | "coral" | "blue" | "lavender"; value: number; label: string; caption: string; captionClass?: string; href: string }) {
  return (
    <Link href={href} className="flex items-start gap-4 rounded-3xl bg-white/75 p-5 shadow-card transition-colors hover:bg-white">
      <IconTile icon={icon} tone={tone} size="lg" />
      <span>
        <span className="block text-[28px] leading-none font-semibold text-navy-900">{value}</span>
        <span className="mt-1.5 block text-navy-900">{label}</span>
        <span className={`mt-1 block text-sm ${captionClass ?? "text-muted"}`}>{caption}</span>
      </span>
    </Link>
  );
}
