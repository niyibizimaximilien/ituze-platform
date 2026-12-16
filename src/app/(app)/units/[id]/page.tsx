import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Coins, CreditCard, FileText, Pencil, Phone, UserPlus, Wrench } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { UnitTile } from "@/components/property/unit-tile";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/misc";
import { StatCard, StatRow } from "@/components/ui/stat";
import { formatDate, formatRWF } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { NotFoundError } from "@/server/auth/context";
import { requireActor } from "@/server/auth/current";
import { getUnit } from "@/server/services/units";

export const metadata = { title: "Unit Details" };

export default async function UnitPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const actor = await requireActor("units.view");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const data = await getUnit(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const { unit: u, activeLease: lease, owing, nextDue } = data;
  const canEdit = actor.permissions.has("units.manage");
  const canAddTenant = actor.permissions.has("tenants.manage") && actor.permissions.has("leases.manage") && (u.status === "AVAILABLE" || u.status === "RESERVED");
  const facts = [
    ["Property", <Link key="p" href={`/properties/${u.property.id}`} className="text-coral-600 hover:underline">{u.property.name}</Link>],
    ["Reference", u.code],
    ["Floor", u.floor ?? "—"],
    ["Block / Wing", u.section ?? "—"],
    ["Type", u.unitType ?? "—"],
    ["Size", u.sizeSqm ? `${u.sizeSqm} m²` : "—"],
    ["Bedrooms", u.bedrooms ?? "—"],
    ["Bathrooms", u.bathrooms ?? "—"],
    ["Asking rent", formatRWF(u.rentAmount)],
  ] as const;
  const actions = (
    <>
      {canEdit && <ButtonLink href={`/units/${u.id}/edit`} variant="secondary" icon={<Pencil className="size-4" />}>Edit</ButtonLink>}
      {canAddTenant && <ButtonLink href={`/tenants/new?unit=${u.id}`} icon={<UserPlus className="size-5" />}>Add Tenant</ButtonLink>}
    </>
  );

  const tenantBlock = lease ? (
    <Link href={`/tenants/${lease.tenant.id}`} className="flex items-center gap-4 rounded-3xl bg-white/80 p-4 shadow-card hover:bg-white">
      <Avatar name={lease.tenant.fullName} src={lease.tenant.photoUrl} size={56} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg font-semibold text-navy-900">{lease.tenant.fullName}</span>
        <span className="flex items-center gap-1 text-sm text-muted"><Phone className="size-3.5" />{formatPhone(lease.tenant.phone)}</span>
      </span>
      <StatusBadge status="ACTIVE" />
    </Link>
  ) : (
    <p className="rounded-3xl bg-lavender-100/70 px-5 py-4 text-muted">No tenant. This unit is {u.status === "AVAILABLE" ? "vacant" : u.status.toLowerCase().replace("_", " ")}.</p>
  );

  return (
    <Screen title={`Unit ${u.name}`} mobileTitle="Unit Details" subtitle={`${u.property.name} · ${u.code}`} back={`/properties/${u.property.id}`} mobileSearch={false} actions={actions}>
      {sp.saved && <Notice>Changes saved.</Notice>}

      {/* ── Phone ── */}
      <div className="space-y-5 lg:hidden">
        <div className="flex items-center gap-4">
          <UnitTile seed={u.name + u.property.name} src={u.imageUrl} size={96} className="rounded-3xl" />
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-semibold text-navy-900">Unit {u.name}</h2>
            <p className="text-muted">{u.property.name}</p>
            <StatusBadge status={u.status} className="mt-2" />
          </div>
          {canEdit && <Link href={`/units/${u.id}/edit`} aria-label="Edit unit" className="inline-flex size-12 items-center justify-center self-start rounded-2xl bg-lavender-200/70 text-navy-700"><Pencil className="size-5" /></Link>}
        </div>
        {tenantBlock}
        <div className="space-y-3">
          <StatRow icon={Coins} tone="amber" title="Monthly Rent" value={formatRWF(lease?.rentAmount ?? u.rentAmount)} valueClass="text-base" />
          {lease && <StatRow icon={CreditCard} tone="coral" title="Balance Due" caption={nextDue ? `Next due ${formatDate(nextDue.dueDate)}` : "Nothing owing"} value={formatRWF(owing)} valueClass={owing ? "text-base text-danger-600" : "text-base"} />}
          {lease && <StatRow icon={CalendarDays} tone="violet" title="Lease Ends" value={formatDate(lease.endDate)} valueClass="text-base" />}
          <StatRow icon={Wrench} tone="teal" title="Repairs" caption="Last 5 requests" value={u.maintenance.length} />
        </div>
        <Card className="bg-lavender-100/60 shadow-none">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {facts.map(([k, val]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="font-medium text-navy-900">{val}</dd></div>)}
          </dl>
        </Card>
        {canAddTenant && <ButtonLink href={`/tenants/new?unit=${u.id}`} size="lg" arrow>Add Tenant to this Unit</ButtonLink>}
      </div>

      {/* ── Desktop ── */}
      <div className="hidden space-y-6 lg:block">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <StatCard icon={Coins} tone="amber" label="Monthly rent" value={formatRWF(lease?.rentAmount ?? u.rentAmount)} caption={lease ? "On the active lease" : "Asking rent"} />
          <StatCard icon={CreditCard} tone="coral" label="Balance due" value={formatRWF(owing)} caption={nextDue ? `Next due ${formatDate(nextDue.dueDate)}` : "Nothing owing"} highlight={owing > 0} />
          <StatCard icon={CalendarDays} tone="violet" label="Lease ends" value={lease ? formatDate(lease.endDate) : "—"} caption={lease ? lease.code : "No active lease"} />
          <StatCard icon={Wrench} tone="teal" label="Repairs" value={u.maintenance.length} caption="Most recent requests" />
        </div>
        <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
          <Card className="self-start">
            <UnitTile seed={u.name + u.property.name} src={u.imageUrl} size={0} className="h-48 w-full rounded-3xl" />
            <div className="mt-4 flex items-center justify-between"><h2 className="text-xl font-semibold text-navy-900">Unit {u.name}</h2><StatusBadge status={u.status} /></div>
            <dl className="mt-4 space-y-2.5 text-sm">
              {facts.map(([k, val]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="text-right font-medium text-navy-900">{val}</dd></div>)}
            </dl>
            {u.description && <p className="mt-4 border-t border-lavender-200 pt-4 text-sm text-muted">{u.description}</p>}
          </Card>
          <div className="space-y-6">
            <Card>
              <CardHeader title="Current tenant" />
              {tenantBlock}
            </Card>
            <Card>
              <CardHeader title="Lease history" />
              {u.leases.length === 0 ? <p className="py-6 text-center text-muted">This unit has never been leased.</p> : (
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-muted"><th className="pb-3 font-normal">Lease</th><th className="pb-3 font-normal">Tenant</th><th className="pb-3 font-normal">Period</th><th className="pb-3 font-normal">Rent</th><th className="pb-3 font-normal">Status</th></tr></thead>
                  <tbody>
                    {u.leases.map((l) => (
                      <tr key={l.id} className="border-t border-lavender-200">
                        <td className="py-3"><span className="inline-flex items-center gap-2 font-medium text-navy-900"><FileText className="size-4 text-lavender-600" />{l.code}</span></td>
                        <td className="py-3"><Link href={`/tenants/${l.tenant.id}`} className="text-navy-900 hover:text-coral-600">{l.tenant.fullName}</Link></td>
                        <td className="py-3 text-muted">{formatDate(l.startDate)} – {formatDate(l.endDate)}</td>
                        <td className="py-3 text-navy-900">{formatRWF(l.rentAmount)}</td>
                        <td className="py-3"><StatusBadge status={l.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
            <Card>
              <CardHeader title="Repairs" />
              {u.maintenance.length === 0 ? <p className="py-6 text-center text-muted">No repairs reported for this unit.</p> : (
                <ul className="divide-y divide-lavender-200">
                  {u.maintenance.map((m) => (
                    <li key={m.id} className="flex items-center gap-3 py-3">
                      <Wrench className="size-4 text-coral-500" />
                      <span className="flex-1 text-navy-900">{m.title}</span>
                      <span className="text-xs text-muted">{formatDate(m.reportedAt)}</span>
                      <StatusBadge status={m.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      </div>
    </Screen>
  );
}
