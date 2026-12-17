import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Coins, CreditCard, EllipsisVertical, Home, MapPin, Pencil, Plus, Users, Wrench } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { PropertyThumb } from "@/components/property/property-thumb";
import { UnitStatusDot, UnitTile } from "@/components/property/unit-tile";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, Fab, Notice, SeeMore } from "@/components/ui/misc";
import { StatCard, StatRow } from "@/components/ui/stat";
import { formatRWF } from "@/lib/format";
import { NotFoundError } from "@/server/auth/context";
import { requireActor } from "@/server/auth/current";
import { getProperty } from "@/server/services/properties";

export const metadata = { title: "Property Details" };

export default async function PropertyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string; saved?: string }> }) {
  const actor = await requireActor("properties.view");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const data = await getProperty(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const { property: p, units, stats } = data;
  const canEdit = actor.permissions.has("properties.manage");
  const canAddUnit = actor.permissions.has("units.manage") && p.status !== "ARCHIVED";
  const location = [p.address, p.district].filter(Boolean).join(", ") || p.city || "—";
  const planned = p.plannedUnits && p.plannedUnits > stats.units ? p.plannedUnits - stats.units : 0;

  const notices = (
    <>
      {sp.created && <Notice>Property saved. {canAddUnit ? "Now add its rental units." : ""}</Notice>}
      {sp.saved && <Notice>Changes saved.</Notice>}
      {p.status === "ARCHIVED" && <Notice tone="info">This property is archived. It stays here for history only.</Notice>}
      {planned > 0 && canAddUnit && (
        <Notice tone="info">
          You planned {p.plannedUnits} units and {stats.units} {stats.units === 1 ? "is" : "are"} set up.{" "}
          <Link href={`/units/new?property=${p.id}`} className="font-medium text-coral-600 underline">Add the remaining {planned}</Link>
        </Notice>
      )}
    </>
  );

  return (
    <Screen
      title={p.name}
      mobileTitle="Property Details"
      subtitle={`${p.code} · ${location}`}
      back="/properties"
      mobileSearch={false}
      actions={
        <>
          {canEdit && <ButtonLink href={`/properties/${p.id}/edit`} variant="secondary" icon={<Pencil className="size-4" />}>Edit</ButtonLink>}
          {canAddUnit && <ButtonLink href={`/units/new?property=${p.id}`} icon={<Plus className="size-5" />}>Add Unit</ButtonLink>}
        </>
      }
    >
      {/* ── Phone (mockup 7) ── */}
      <div className="lg:hidden">
        {notices}
        <div className="flex items-center gap-3 rounded-3xl bg-white/85 p-3 shadow-card">
          <PropertyThumb name={p.name} src={p.coverImageUrl} size={84} className="rounded-2xl" />
          <div className="min-w-0 flex-1">
            <h2 className="line-clamp-2 text-lg leading-tight font-semibold text-navy-900">{p.name}</h2>
            <p className="mt-1 truncate text-sm text-muted">{p.city ?? p.district ?? "—"} • {stats.units} Units</p>
          </div>
          {canEdit && (
            <div className="flex shrink-0 gap-1.5 self-start">
              <Link href={`/properties/${p.id}/edit`} aria-label="Edit property" className="inline-flex size-10 items-center justify-center rounded-xl bg-lavender-200/70 text-navy-700"><Pencil className="size-5" /></Link>
              <details className="relative">
                <summary className="inline-flex size-10 list-none items-center justify-center rounded-xl bg-lavender-200/70 text-navy-900" aria-label="More actions"><EllipsisVertical className="size-5" /></summary>
                <div className="absolute right-0 z-20 mt-2 w-52 rounded-2xl bg-white p-2 shadow-card">
                  {canAddUnit && <Link href={`/units/new?property=${p.id}`} className="block rounded-xl px-3 py-2 text-sm hover:bg-lavender-100">Add unit</Link>}
                  <Link href={`/units?property=${p.id}`} className="block rounded-xl px-3 py-2 text-sm hover:bg-lavender-100">All units</Link>
                  <Link href={`/properties/${p.id}/edit`} className="block rounded-xl px-3 py-2 text-sm hover:bg-lavender-100">Edit or archive</Link>
                </div>
              </details>
            </div>
          )}
        </div>
        <div className="mt-6 space-y-3">
          <StatRow icon={Users} tone="violet" title="Occupancy" value={<span>{stats.occupied} / {stats.units} <span className="font-normal text-muted">({stats.occupancyRate}%)</span></span>} valueClass="text-[15px]" href={`/units?property=${p.id}`} chevron />
          <StatRow icon={Coins} tone="amber" title="Monthly Income" value={formatRWF(stats.monthlyIncome)} valueClass="text-[15px]" href={`/units?property=${p.id}&status=OCCUPIED`} chevron />
          <StatRow icon={CreditCard} tone="coral" title="Due Payments" value={formatRWF(stats.duePayments)} valueClass="text-[15px]" href="/arrears" chevron />
          <StatRow icon={Wrench} tone="teal" title="Maintenance Requests" value={`${stats.openMaintenance} Open`} valueClass={stats.openMaintenance ? "text-base text-danger-600" : "text-base"} href="/maintenance" chevron />
        </div>
        <div className="mt-8 flex items-center justify-between">
          <h3 className="text-2xl font-semibold text-navy-900">Units</h3>
          {units.length > 3 && <SeeMore href={`/units?property=${p.id}`} />}
        </div>
        <div className="mt-4 space-y-3">
          {units.length === 0 ? (
            <EmptyState icon={Home} title="No units yet" body="Add the apartments, rooms or shops in this building." action={canAddUnit && <ButtonLink href={`/units/new?property=${p.id}`} icon={<Plus className="size-5" />}>Add Unit</ButtonLink>} />
          ) : (
            units.slice(0, 3).map((u) => (
              <Link key={u.id} href={`/units/${u.id}`} className="flex items-center gap-4 rounded-3xl bg-white/80 p-3.5 shadow-card">
                <UnitTile seed={u.name} />
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-semibold text-navy-900">{u.name}</span>
                  <UnitStatusDot status={u.status} owing={u.amountOwing} />
                </span>
                <ChevronRight className="size-5 text-subtle" />
              </Link>
            ))
          )}
        </div>
        {canAddUnit && <Fab href={`/units/new?property=${p.id}`} label="Add unit" />}
      </div>

      {/* ── Desktop ── */}
      <div className="hidden space-y-6 lg:block">
        {notices}
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <StatCard icon={Users} tone="violet" label="Occupancy" value={`${stats.occupied} / ${stats.units}`} caption={`${stats.occupancyRate}% occupied`} />
          <StatCard icon={Coins} tone="amber" label="Monthly Income" value={formatRWF(stats.monthlyIncome)} caption="Rent on active leases" />
          <StatCard icon={CreditCard} tone="coral" label="Due Payments" value={formatRWF(stats.duePayments)} caption="Unpaid rent already due" highlight={stats.duePayments > 0} />
          <StatCard icon={Wrench} tone="teal" label="Maintenance" value={`${stats.openMaintenance} open`} caption="Requests not yet completed" />
        </div>
        <div className="grid gap-6 xl:grid-cols-[340px_1fr]">
          <Card className="self-start p-0 lg:p-0">
            <PropertyThumb name={p.name} src={p.coverImageUrl} className="h-56 w-full rounded-t-[1.75rem] rounded-b-none" />
            <dl className="space-y-3 p-6 text-sm">
              <Row label="Reference">{p.code}</Row>
              <Row label="Type">{p.propertyType?.name ?? "—"}</Row>
              <Row label="Location"><span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{location}</span></Row>
              {p.sector && <Row label="Sector">{p.sector}</Row>}
              <Row label="Planned units">{p.plannedUnits ?? "—"}</Row>
              <Row label="Rent range">{p.rentMin != null || p.rentMax != null ? `${formatRWF(p.rentMin)} – ${formatRWF(p.rentMax)}` : "—"}</Row>
              <Row label="Status"><StatusBadge status={p.status} /></Row>
              {p.description && <p className="border-t border-lavender-200 pt-3 text-muted">{p.description}</p>}
            </dl>
          </Card>
          <Card>
            <CardHeader title={`Units (${units.length})`} action={<SeeMore href={`/units?property=${p.id}`}>Open unit setup</SeeMore>} />
            {units.length === 0 ? (
              <EmptyState icon={Home} title="No units yet" body="Add the apartments, rooms or shops in this building." action={canAddUnit && <ButtonLink href={`/units/new?property=${p.id}`} icon={<Plus className="size-5" />}>Add Unit</ButtonLink>} />
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted">
                    <th className="pb-3 font-normal">Unit</th>
                    <th className="pb-3 font-normal">Floor · Size</th>
                    <th className="pb-3 font-normal">Rent</th>
                    <th className="pb-3 font-normal">Tenant</th>
                    <th className="pb-3 font-normal">Balance due</th>
                    <th className="pb-3 font-normal">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {units.map((u) => (
                    <tr key={u.id} className="border-t border-lavender-200">
                      <td className="py-3"><Link href={`/units/${u.id}`} className="flex items-center gap-3 font-semibold text-navy-900 hover:text-coral-600"><UnitTile seed={u.name} size={36} className="rounded-xl" />{u.name}</Link></td>
                      <td className="py-3 text-muted">{[u.floor, u.sizeSqm ? `${u.sizeSqm} m²` : null].filter(Boolean).join(" · ") || "—"}</td>
                      <td className="py-3 text-navy-900">{formatRWF(u.lease?.rentAmount ?? u.rentAmount)}</td>
                      <td className="py-3">
                        {u.lease ? (
                          <Link href={`/tenants/${u.lease.tenant.id}`} className="flex items-center gap-2 text-navy-900 hover:text-coral-600"><Avatar name={u.lease.tenant.fullName} src={u.lease.tenant.photoUrl} size={28} round />{u.lease.tenant.fullName}</Link>
                        ) : <span className="text-muted">—</span>}
                      </td>
                      <td className={u.amountOwing > 0 ? "py-3 font-semibold text-danger-600" : "py-3 text-muted"}>{u.amountOwing > 0 ? formatRWF(u.amountOwing) : "—"}</td>
                      <td className="py-3">{u.status === "OCCUPIED" && u.amountOwing > 0 ? <Badge tone="red">Due Payment</Badge> : <StatusBadge status={u.status} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      </div>
    </Screen>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium text-navy-900">{children}</dd>
    </div>
  );
}
