import Link from "next/link";
import { Building2, MapPin, Plus, SlidersHorizontal } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { PropertyThumb } from "@/components/property/property-thumb";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Fab, Notice, SearchBox, SeeMore } from "@/components/ui/misc";
import { PillTabs } from "@/components/ui/tabs";
import { formatRWF, percent } from "@/lib/format";
import { requireActor } from "@/server/auth/current";
import { listProperties, type PropertyFilter } from "@/server/services/properties";

export const metadata = { title: "Properties" };

type Search = { filter?: string; q?: string; all?: string; archived?: string };
const MOBILE_PAGE = 6;

export default async function PropertiesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const actor = await requireActor("properties.view");
  const sp = await searchParams;
  const filter: PropertyFilter = sp.filter === "occupied" || sp.filter === "vacant" ? sp.filter : "all";
  const { rows, total, occupiedCount, vacantCount } = await listProperties(actor, { filter, q: sp.q?.trim() || undefined });
  const canAdd = actor.permissions.has("properties.manage");
  const href = (f: PropertyFilter) => `/properties${f === "all" ? "" : `?filter=${f}`}`;
  const tabs = [
    { label: "All", href: href("all"), active: filter === "all", count: total },
    { label: "Occupied", href: href("occupied"), active: filter === "occupied", count: occupiedCount },
    { label: "Vacant", href: href("vacant"), active: filter === "vacant", count: vacantCount },
  ];
  const mobileRows = sp.all ? rows : rows.slice(0, MOBILE_PAGE);
  const empty = (
    <EmptyState
      icon={Building2}
      title={total === 0 ? "No properties yet" : "No properties match"}
      body={total === 0 ? "Add your first building. You'll set up its units and tenants next." : "Try another filter or search."}
      action={total === 0 && canAdd && <ButtonLink href="/properties/new" icon={<Plus className="size-5" />}>Add Property</ButtonLink>}
    />
  );

  return (
    <Screen
      title="Properties"
      mobileTitle="Ituze"
      subtitle="Every building you manage, with live occupancy and rent."
      tabs={tabs}
      actions={canAdd && <ButtonLink href="/properties/new" icon={<Plus className="size-5" />}>Add Property</ButtonLink>}
    >
      {sp.archived && <Notice>Property archived. Its history is kept.</Notice>}

      {/* ── Phone (mockup 10) ── */}
      <div className="lg:hidden">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-[22px] font-semibold text-navy-900">Properties Overview</h2>
            <p className="text-muted">{rows.length} {rows.length === 1 ? "Property" : "Properties"}</p>
          </div>
          <details className="relative">
            <summary className="list-none rounded-full p-2 hover:bg-lavender-100" aria-label="Search properties"><SlidersHorizontal className="size-6 text-navy-900" /></summary>
            <div className="absolute right-0 z-20 mt-2 w-72 rounded-3xl bg-white p-4 shadow-card">
              <SearchBox q={sp.q} placeholder="Search by name or area" hidden={{ filter: filter === "all" ? undefined : filter }} />
            </div>
          </details>
        </div>
        <div className="mt-6">
          {rows.length === 0 ? empty : (
            <ul className="space-y-3">
              {mobileRows.map((p) => (
                <li key={p.id}>
                  <Link href={`/properties/${p.id}`} className="flex items-center gap-3 rounded-3xl bg-white/85 p-3 shadow-card transition-opacity active:opacity-80">
                    <PropertyThumb name={p.name} src={p.coverImageUrl} size={60} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-semibold text-navy-900">{p.name}</span>
                      <span className="flex text-sm text-muted"><span className="truncate">{p.sector ?? p.district ?? p.address ?? p.city}</span><span className="shrink-0">&nbsp;· {p.units.total} Units</span></span>
                    </span>
                    <RightSide p={p} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {rows.length > MOBILE_PAGE && !sp.all && (
            <div className="mt-6"><SeeMore href={`/properties?${new URLSearchParams({ ...(filter !== "all" ? { filter } : {}), ...(sp.q ? { q: sp.q } : {}), all: "1" })}`} /></div>
          )}
        </div>
        {canAdd && <Fab href="/properties/new" label="Add property" />}
      </div>

      {/* ── Desktop: card grid ── */}
      <div className="hidden lg:block">
        <div className="mb-6 flex items-center justify-between gap-4">
          <PillTabs items={tabs} />
          <SearchBox q={sp.q} placeholder="Search properties..." hidden={{ filter: filter === "all" ? undefined : filter }} />
        </div>
        {rows.length === 0 ? empty : (
          <ul className="grid grid-cols-2 gap-6 xl:grid-cols-3 2xl:grid-cols-4">
            {rows.map((p) => {
              const occ = percent(p.units.occupied, p.units.total);
              return (
                <li key={p.id}>
                  <Link href={`/properties/${p.id}`} className="group block overflow-hidden rounded-[1.75rem] bg-white/75 shadow-card transition-shadow hover:shadow-lg">
                    <PropertyThumb name={p.name} src={p.coverImageUrl} className="h-44 w-full rounded-none" />
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-lg font-semibold text-navy-900 group-hover:text-coral-600">{p.name}</p>
                          <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-muted"><MapPin className="size-3.5 shrink-0" />{p.address ?? p.city}</p>
                        </div>
                        {p.propertyType && <Badge tone="violet">{p.propertyType.name}</Badge>}
                      </div>
                      <div className="mt-4">
                        <div className="flex justify-between text-xs text-muted">
                          <span>{p.units.occupied} of {p.units.total} units occupied</span>
                          <span className="font-medium text-navy-900">{occ}%</span>
                        </div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-lavender-200">
                          <div className="h-full rounded-full bg-coral-500" style={{ width: `${occ}%` }} />
                        </div>
                      </div>
                      <div className="mt-4 flex items-end justify-between border-t border-lavender-200 pt-3">
                        <span className="text-xs text-muted">Rent roll</span>
                        <RightSide p={p} />
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Screen>
  );
}

function RightSide({ p }: { p: { monthlyRent: number; units: { total: number; occupied: number } } }) {
  if (p.units.total === 0) return <Badge tone="gray">No units yet</Badge>;
  if (p.units.occupied === 0) return <Badge tone="red" className="px-4 py-1.5 text-sm">Vacant</Badge>;
  if (p.monthlyRent === 0) return <Badge tone="green" className="px-4 py-1.5 text-sm">Occupied</Badge>;
  return (
    <span className="shrink-0 text-right">
      <span className="block text-[15px] font-semibold text-navy-900">{formatRWF(p.monthlyRent)}</span>
      <span className="block text-sm text-muted">/ month</span>
    </span>
  );
}
