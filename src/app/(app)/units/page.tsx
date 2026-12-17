import Link from "next/link";
import { Home, Plus, SlidersHorizontal } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { HouseMark } from "@/components/brand/logo";
import { UnitTile } from "@/components/property/unit-tile";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, Notice, SeeMore } from "@/components/ui/misc";
import { PillTabs } from "@/components/ui/tabs";
import { formatRWF } from "@/lib/format";
import { NotFoundError } from "@/server/auth/context";
import { requireActor } from "@/server/auth/current";
import { listPropertyOptions } from "@/server/services/dashboard";
import { isUnitStatus, listUnits } from "@/server/services/units";
import { notFound } from "next/navigation";

export const metadata = { title: "Units" };

type Search = { property?: string; status?: string; q?: string; all?: string; added?: string };
const MOBILE_PAGE = 5;

export default async function UnitsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const actor = await requireActor("units.view");
  const sp = await searchParams;
  const status = isUnitStatus(sp.status) ? sp.status : undefined;
  const [data, properties] = await Promise.all([
    listUnits(actor, { propertyId: sp.property || undefined, status, q: sp.q?.trim() || undefined }).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e))),
    listPropertyOptions(actor),
  ]);
  if (!data) notFound();
  const { units, counts } = data;
  const property = properties.find((p) => p.id === sp.property);
  const canAdd = actor.permissions.has("units.manage") && properties.length > 0;
  const addHref = `/units/new${property ? `?property=${property.id}` : ""}`;
  const qs = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ property: sp.property, q: sp.q, ...extra })) if (v) p.set(k, v);
    const s = p.toString();
    return `/units${s ? `?${s}` : ""}`;
  };
  const totalActive = (counts.AVAILABLE ?? 0) + (counts.OCCUPIED ?? 0) + (counts.RESERVED ?? 0) + (counts.UNDER_MAINTENANCE ?? 0);
  const tabs = [
    { label: "All", href: qs({}), active: !status, count: totalActive },
    { label: "Occupied", href: qs({ status: "OCCUPIED" }), active: status === "OCCUPIED", count: counts.OCCUPIED ?? 0 },
    { label: "Vacant", href: qs({ status: "AVAILABLE" }), active: status === "AVAILABLE", count: counts.AVAILABLE ?? 0 },
    { label: "Reserved", href: qs({ status: "RESERVED" }), active: status === "RESERVED", count: counts.RESERVED ?? 0 },
    { label: "Maintenance", href: qs({ status: "UNDER_MAINTENANCE" }), active: status === "UNDER_MAINTENANCE", count: counts.UNDER_MAINTENANCE ?? 0 },
    { label: "Inactive", href: qs({ status: "INACTIVE" }), active: status === "INACTIVE", count: counts.INACTIVE ?? 0 },
  ];
  const mobileUnits = sp.all ? units : units.slice(0, MOBILE_PAGE);
  const empty = (
    <EmptyState
      icon={Home}
      title={properties.length === 0 ? "Add a property first" : "No units here yet"}
      body={properties.length === 0 ? "Units belong to a property. Register the building, then set up its units." : "Set up the apartments, rooms or shops you rent out."}
      action={properties.length === 0 ? actor.permissions.has("properties.manage") && <ButtonLink href="/properties/new" icon={<Plus className="size-5" />}>Add Property</ButtonLink> : canAdd && <ButtonLink href={addHref} icon={<Plus className="size-5" />}>Add Unit</ButtonLink>}
    />
  );
  const filters = (
    <form method="get" className="flex flex-wrap items-center gap-3">
      {status && <input type="hidden" name="status" value={status} />}
      <select name="property" defaultValue={sp.property ?? ""} className="h-11 rounded-full bg-white/80 px-4 text-sm text-navy-900 shadow-card outline-none">
        <option value="">All properties</option>
        {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <input name="q" defaultValue={sp.q} placeholder="Unit name..." aria-label="Search units" className="h-11 w-40 rounded-full bg-white/80 px-4 text-sm shadow-card outline-none placeholder:text-muted" />
      <button className="h-11 rounded-full bg-navy-900 px-5 text-sm font-medium text-white">Apply</button>
    </form>
  );

  return (
    <Screen
      title={property ? `${property.name} · Units` : "Units"}
      mobileTitle="Unit Setup"
      subtitle="Set up and track every rentable unit."
      back={property ? `/properties/${property.id}` : "/dashboard"}
      mobileSearch={false}
      mobileHeaderExtra={<p className="mt-4 flex items-center gap-2 text-xl font-semibold"><HouseMark className="size-7 text-coral-500" />Ituze</p>}
      actions={canAdd && <ButtonLink href={addHref} icon={<Plus className="size-5" />}>Add Unit</ButtonLink>}
    >
      {sp.added && <Notice>{sp.added === "1" ? "Unit added." : `${sp.added} units added.`}</Notice>}

      {/* ── Phone (mockup 9) ── */}
      <div className="lg:hidden">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-[22px] font-semibold text-navy-900">Rental Units</h2>
            <p className="text-[15px] text-muted">{property ? `${property.name} · ${units.length} units` : "Manage and set up your rental units"}</p>
          </div>
          <details className="relative">
            <summary className="list-none rounded-full p-2 hover:bg-lavender-100" aria-label="Filter units"><SlidersHorizontal className="size-6 text-navy-900" /></summary>
            <div className="absolute right-0 z-20 mt-2 w-[19rem] rounded-3xl bg-white p-4 shadow-card">
              {filters}
              <div className="mt-3 flex flex-wrap gap-2">
                {tabs.map((t) => <Link key={t.label} href={t.href} className={t.active ? "rounded-full bg-navy-900 px-3 py-1.5 text-xs text-white" : "rounded-full bg-lavender-100 px-3 py-1.5 text-xs text-navy-900"}>{t.label} ({t.count})</Link>)}
              </div>
            </div>
          </details>
        </div>
        <div className="mt-6">
          {units.length === 0 ? empty : (
            <ul className="space-y-3">
              {mobileUnits.map((u) => (
                <li key={u.id}>
                  <Link href={`/units/${u.id}`} className="flex items-center gap-3 rounded-3xl bg-white/85 p-3 shadow-card transition-opacity active:opacity-80">
                    <UnitTile seed={u.name + u.property.name} src={u.imageUrl} size={56} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-lg font-semibold text-navy-900">Unit {u.name}</span>
                      <span className="block truncate text-[15px] text-muted">{[u.floor, u.sizeSqm ? `${u.sizeSqm} m²` : null].filter(Boolean).join(" • ") || u.property.name}</span>
                    </span>
                    <StatusBadge status={u.status} className="px-4 py-1.5 text-sm" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {units.length > MOBILE_PAGE && !sp.all && <div className="mt-5"><SeeMore href={qs({ status, all: "1" })} /></div>}
          {canAdd && <ButtonLink href={addHref} size="lg" className="mt-8">Add Unit <Plus className="size-5" /></ButtonLink>}
        </div>
      </div>

      {/* ── Desktop ── */}
      <div className="hidden lg:block">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <PillTabs items={tabs} />
          {filters}
        </div>
        {units.length === 0 ? empty : (
          <Card>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted">
                  <th className="pb-3 font-normal">Unit</th>
                  {!property && <th className="pb-3 font-normal">Property</th>}
                  <th className="pb-3 font-normal">Floor</th>
                  <th className="pb-3 font-normal">Size</th>
                  <th className="pb-3 font-normal">Type</th>
                  <th className="pb-3 font-normal">Rent / month</th>
                  <th className="pb-3 font-normal">Tenant</th>
                  <th className="pb-3 font-normal">Status</th>
                </tr>
              </thead>
              <tbody>
                {units.map((u) => (
                  <tr key={u.id} className="border-t border-lavender-200">
                    <td className="py-3"><Link href={`/units/${u.id}`} className="flex items-center gap-3 font-semibold text-navy-900 hover:text-coral-600"><UnitTile seed={u.name + u.property.name} src={u.imageUrl} size={40} className="rounded-xl" />{u.name}</Link></td>
                    {!property && <td className="py-3"><Link href={`/properties/${u.property.id}`} className="text-navy-700 hover:text-coral-600">{u.property.name}</Link></td>}
                    <td className="py-3 text-muted">{u.floor ?? "—"}</td>
                    <td className="py-3 text-muted">{u.sizeSqm ? `${u.sizeSqm} m²` : "—"}</td>
                    <td className="py-3 text-muted">{[u.unitType, u.bedrooms != null ? `${u.bedrooms} bd` : null].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="py-3 font-medium text-navy-900">{formatRWF(u.rentAmount)}</td>
                    <td className="py-3">{u.lease ? <Link href={`/tenants/${u.lease.tenant.id}`} className="flex items-center gap-2 text-navy-900 hover:text-coral-600"><Avatar name={u.lease.tenant.fullName} src={u.lease.tenant.photoUrl} size={28} round />{u.lease.tenant.fullName}</Link> : <span className="text-muted">—</span>}</td>
                    <td className="py-3"><StatusBadge status={u.status} /></td>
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
