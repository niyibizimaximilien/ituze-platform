import Link from "next/link";
import { CheckCircle2, Hourglass, Plus, RefreshCw, Wrench } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";
import { EmptyState, Fab, SearchBox, SeeMore } from "@/components/ui/misc";
import { PillTabs } from "@/components/ui/tabs";
import { CategoryIcon, MaintBadge, PriorityBadge } from "@/components/maintenance/bits";
import { formatDate } from "@/lib/format";
import { requireActor } from "@/server/auth/current";
import { listRequests, type MaintTab } from "@/server/services/maintenance";

export const metadata = { title: "Maintenance Requests" };

type Search = { tab?: string; q?: string; all?: string; priority?: string };
const TABS: MaintTab[] = ["all", "open", "progress", "done"];
const MOBILE_PAGE = 6;

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<Search> }) {
  const actor = await requireActor("maintenance.view", "maintenance.work");
  const sp = await searchParams;
  // Phones open on "Open" like the mockup; desktop shows all when no tab is chosen.
  const tab: MaintTab = TABS.includes(sp.tab as MaintTab) ? (sp.tab as MaintTab) : "all";
  const { rows, counts } = await listRequests(actor, { tab, q: sp.q?.trim() || undefined, priority: sp.priority });
  const canCreate = actor.permissions.has("maintenance.create");
  const href = (t: MaintTab) => `/maintenance${t === "all" ? "" : `?tab=${t}`}`;
  const phoneTabs = [
    { label: "Open", href: href("open"), active: tab === "open" || tab === "all" },
    { label: "In Progress", href: href("progress"), active: tab === "progress" },
    { label: "Done", href: href("done"), active: tab === "done" },
  ];
  const desktopTabs = [
    { label: `All Requests (${counts.all})`, href: href("all"), active: tab === "all" },
    { label: `Open (${counts.open})`, href: href("open"), active: tab === "open" },
    { label: `In Progress (${counts.progress})`, href: href("progress"), active: tab === "progress" },
    { label: `Done (${counts.done})`, href: href("done"), active: tab === "done" },
  ];
  const phoneRows = (tab === "all" ? rows.filter((r) => ["SUBMITTED", "PENDING_REVIEW", "APPROVED"].includes(r.status)) : rows);
  const shown = sp.all ? phoneRows : phoneRows.slice(0, MOBILE_PAGE);
  const addBtn = canCreate && <ButtonLink href="/maintenance/new" icon={<Plus className="size-5" />}>Add Maintenance Request</ButtonLink>;
  const empty = (n: number) => <EmptyState icon={Wrench} title={counts.all === 0 ? "No repair requests yet" : "Nothing here"} body={counts.all === 0 ? "Log a repair when a tenant reports a problem." : n === 0 && sp.q ? "Try another search." : "No requests in this group."} action={counts.all === 0 && addBtn} />;
  const who = (r: (typeof rows)[number]) => [r.unit ? `Unit ${r.unit.name}` : r.property.name, r.tenant?.fullName].filter(Boolean).join(" · ");

  return (
    <Screen title="Maintenance Requests" mobileTitle="Maintenance" subtitle="Track, assign and resolve property maintenance issues." tabs={phoneTabs} actions={addBtn}>
      {/* ── Phone (mockup 18) ── */}
      <div className="lg:hidden">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-[26px] font-semibold text-navy-900">Maintenance Requests</h2>
            <p className="text-lg text-muted">{phoneRows.length} {phoneRows.length === 1 ? "Request" : "Requests"}</p>
          </div>
          <details className="relative">
            <summary className="list-none rounded-full p-2 hover:bg-lavender-100" aria-label="Search requests"><svg viewBox="0 0 24 24" className="size-6 text-navy-900" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg></summary>
            <div className="absolute right-0 z-20 mt-2 w-72 rounded-3xl bg-white p-4 shadow-card"><SearchBox q={sp.q} placeholder="Issue, unit, tenant, MR-" hidden={{ tab: tab === "all" ? undefined : tab }} /></div>
          </details>
        </div>
        <div className="mt-5">
          {phoneRows.length === 0 ? empty(0) : (
            <ul className="space-y-3">
              {shown.map((r) => (
                <li key={r.id}>
                  <Link href={`/maintenance/${r.id}`} className="flex items-center gap-4 rounded-3xl bg-lavender-100/80 px-3 py-3">
                    <CategoryIcon category={r.category} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-lg font-semibold text-navy-900">{r.title}</span>
                      <span className="block truncate text-[15px] text-muted">{who(r)}</span>
                    </span>
                    <MaintBadge status={r.status} className="text-sm" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {phoneRows.length > MOBILE_PAGE && !sp.all && <div className="mt-6"><SeeMore href={`/maintenance?${new URLSearchParams({ ...(tab !== "all" ? { tab } : {}), all: "1" })}`} /></div>}
        </div>
        {canCreate && <Fab href="/maintenance/new" label="New maintenance request" />}
      </div>

      {/* ── Desktop (mockup 22) ── */}
      <div className="hidden lg:block">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <Kpi icon={Wrench} tone="lavender" value={counts.all} label="Total Requests" href={href("all")} />
          <Kpi icon={Hourglass} tone="coral" value={counts.open} label="Open" href={href("open")} />
          <Kpi icon={RefreshCw} tone="blue" value={counts.progress} label="In Progress" href={href("progress")} />
          <Kpi icon={CheckCircle2} tone="green" value={counts.completed} label="Completed" href={href("done")} />
        </div>
        <Card className="mt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <PillTabs items={desktopTabs} />
            <SearchBox q={sp.q} placeholder="Search issue, unit, tenant..." hidden={{ tab: tab === "all" ? undefined : tab }} />
          </div>
          {rows.length === 0 ? empty(rows.length) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-muted"><th className="pb-3 font-normal">Request</th><th className="pb-3 font-normal">Property / Unit</th><th className="pb-3 font-normal">Tenant</th><th className="pb-3 font-normal">Assigned To</th><th className="pb-3 font-normal">Priority</th><th className="pb-3 font-normal">Date</th><th className="pb-3 font-normal">Status</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className={`border-t border-lavender-200 ${r.priority === "URGENT" && r.status !== "COMPLETED" && r.status !== "REJECTED" ? "bg-coral-50/60" : ""}`}>
                      <td className="py-3">
                        <Link href={`/maintenance/${r.id}`} className="flex items-center gap-3 hover:opacity-80">
                          <CategoryIcon category={r.category} size="sm" />
                          <span className="min-w-0"><span className="block font-semibold text-navy-900">{r.title}</span><span className="block max-w-64 truncate text-xs text-muted">{r.code}{r.description ? ` · ${r.description}` : ""}</span></span>
                        </Link>
                      </td>
                      <td className="py-3 text-navy-900">{r.property.name}<span className="block text-xs text-muted">{r.unit ? `Unit ${r.unit.name}` : "Common area"}</span></td>
                      <td className="py-3">{r.tenant ? <span className="flex items-center gap-2"><Avatar name={r.tenant.fullName} src={r.tenant.photoUrl} size={28} round /><span className="text-navy-900">{r.tenant.fullName}</span></span> : <span className="text-muted">—</span>}</td>
                      <td className="py-3 text-navy-900">{r.technician?.fullName ?? <span className="text-muted">—</span>}</td>
                      <td className="py-3"><PriorityBadge priority={r.priority} /></td>
                      <td className="py-3 whitespace-nowrap text-muted">{formatDate(r.reportedAt)}</td>
                      <td className="py-3"><MaintBadge status={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </Screen>
  );
}

function Kpi({ icon, tone, value, label, href }: { icon: typeof Wrench; tone: "lavender" | "coral" | "blue" | "green"; value: number; label: string; href: string }) {
  return (
    <Link href={href} className="flex items-center gap-4 rounded-3xl bg-white/75 p-5 shadow-card hover:bg-white">
      <IconTile icon={icon} tone={tone} size="lg" />
      <span><span className="block text-[28px] leading-none font-semibold text-navy-900">{value}</span><span className="mt-1 block text-muted">{label}</span></span>
    </Link>
  );
}
