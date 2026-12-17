import { FileText, Paperclip } from "lucide-react";
import { PortalScreen, Panel, Fact, FREQUENCY_LABEL } from "@/components/portal/bits";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/misc";
import { PropertyThumb } from "@/components/property/property-thumb";
import { formatDate, formatRWF } from "@/lib/format";
import { kigaliToday } from "@/lib/dates";
import { scheduleStatus } from "@/server/domain/rent";
import { requireTenant } from "@/server/auth/current";
import { leaseMoney, portalLeases } from "@/server/services/portal";

export const metadata = { title: "My Lease" };

const DEPOSIT: Record<string, string> = { NONE: "No deposit", HELD: "Held", PARTIALLY_REFUNDED: "Partly refunded", REFUNDED: "Refunded", FORFEITED: "Kept" };

export default async function LeasePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const ctx = await requireTenant();
  const sp = await searchParams;
  const leases = await portalLeases(ctx);
  const lease = leases.find((l) => l.id === sp.id) ?? leases[0];
  if (!lease) {
    return (
      <PortalScreen title="My Lease" back="/portal">
        <EmptyState icon={FileText} title="No lease yet" body="Your lease will show here once your property manager sets it up." />
      </PortalScreen>
    );
  }
  const today = kigaliToday();
  const money = leaseMoney(lease, today);
  const tabs = leases.length > 1 ? leases.slice(0, 3).map((l) => ({ label: l.unit.name, href: `/portal/lease?id=${l.id}`, active: l.id === lease.id })) : undefined;

  return (
    <PortalScreen title="My Lease" subtitle={`${lease.code} · ${lease.unit.name}, ${lease.property.name}`} back="/portal" tabs={tabs}>
      <div className="grid gap-4 lg:grid-cols-[1fr_380px] lg:gap-6">
        <div className="space-y-4">
          <Panel>
            <div className="flex items-center gap-3">
              <PropertyThumb name={lease.property.name} src={lease.property.coverImageUrl} size={72} className="rounded-2xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-semibold text-navy-900">{lease.unit.name}</p>
                <p className="truncate text-sm text-muted">{lease.property.name}</p>
                <p className="truncate text-sm text-muted">{[lease.property.address, lease.property.district, lease.property.city].filter(Boolean).join(", ")}</p>
              </div>
              <StatusBadge status={lease.status} />
            </div>
          </Panel>
          <Panel title="Lease terms">
            <div className="divide-y divide-lavender-200">
              <Fact label="Rent" value={`${formatRWF(lease.rentAmount)} / ${FREQUENCY_LABEL[lease.paymentFrequency]}`} strong />
              <Fact label="Start date" value={formatDate(lease.startDate)} />
              <Fact label="End date" value={formatDate(lease.endDate)} />
              {lease.moveInDate && <Fact label="Moved in" value={formatDate(lease.moveInDate)} />}
              <Fact label="Grace period" value={`${lease.gracePeriodDays} days after the due date`} />
              <Fact label="Deposit" value={`${formatRWF(lease.depositAmount)} · ${DEPOSIT[lease.depositStatus] ?? lease.depositStatus}`} />
              <Fact label="Occupants" value={String(lease.occupants)} />
            </div>
            {lease.terms && <p className="mt-3 rounded-2xl bg-lavender-100 p-3 text-sm whitespace-pre-line text-navy-900">{lease.terms}</p>}
          </Panel>
          {lease.documents.length > 0 && (
            <Panel title="Documents">
              <ul className="space-y-1">
                {lease.documents.map((doc) => (
                  <li key={doc.id}><a href={`/files/${doc.storageKey}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl p-2 text-sm text-navy-900 hover:bg-lavender-100"><Paperclip className="size-4" />{doc.fileName}</a></li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
        <div className="space-y-4">
          <Panel title="Rent so far">
            <div className="divide-y divide-lavender-200">
              <Fact label="Owed now" value={formatRWF(money.owedNow)} strong />
              <Fact label="Paid on this lease" value={formatRWF(money.paidTotal)} />
              <Fact label="Left to the end" value={formatRWF(money.leaseRemaining)} />
            </div>
          </Panel>
          <Panel title="Rent schedule">
            <ul className="max-h-[28rem] space-y-1 overflow-y-auto">
              {lease.schedules.map((s) => {
                const st = scheduleStatus(s, today, lease.gracePeriodDays);
                return (
                  <li key={s.id} className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 text-sm">
                    <span className="min-w-0"><span className="block font-medium text-navy-900">Due {formatDate(s.dueDate)}</span><span className="block text-xs text-muted">{formatRWF(s.amountPaid)} of {formatRWF(s.amountDue)} paid</span></span>
                    <StatusBadge status={st} />
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>
      </div>
    </PortalScreen>
  );
}
