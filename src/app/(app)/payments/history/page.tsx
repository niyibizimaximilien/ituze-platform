import Link from "next/link";
import { Download, Plus, Wallet } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, Fab } from "@/components/ui/misc";
import { PillTabs } from "@/components/ui/tabs";
import { PayBadge, PaymentRow, paymentTabs } from "@/components/payments/payment-bits";
import { addDays, kigaliToday } from "@/lib/dates";
import { formatDate, formatRWF } from "@/lib/format";
import { requireActor } from "@/server/auth/current";
import { listPayments, METHOD_LABELS, paymentBadge, PAYMENT_METHODS } from "@/server/services/payments";
import { historyFilter, type HistorySearch } from "@/server/services/payment-filters";

export const metadata = { title: "Transaction History" };

const STATUSES: [string, string][] = [["", "Any status"], ["COMPLETED", "Paid"], ["PENDING", "Pending"], ["REVERSED", "Reversed"], ["FAILED", "Rejected"]];
const PERIODS: [string, string][] = [["", "All time"], ["today", "Today"], ["week", "Last 7 days"], ["month", "This month"]];

export default async function HistoryPage({ searchParams }: { searchParams: Promise<HistorySearch> }) {
  const actor = await requireActor("payments.view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await listPayments(actor, historyFilter(sp), page, 50);
  const canRecord = actor.permissions.has("payments.record");
  const canExport = actor.permissions.has("reports.export");
  const qs = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...extra })) if (v) p.set(k, v);
    return p.toString();
  };

  // Group for the phone list: Today / This Week / Earlier (Kigali days).
  const today = kigaliToday();
  const groups: { title: string; items: typeof data.items }[] = [
    { title: "Today", items: [] }, { title: "This Week", items: [] }, { title: "Earlier", items: [] },
  ];
  for (const p of data.items) {
    const d = kigaliToday(p.paidAt);
    groups[d >= today ? 0 : d >= addDays(today, -6) ? 1 : 2].items.push(p);
  }
  const filtered = !!(sp.q || sp.status || sp.method || sp.period || sp.from || sp.to);
  const empty = <EmptyState icon={Wallet} title={filtered ? "No payments match" : "No payments yet"} body={filtered ? "Try other filters." : "Payments you record show here."} />;

  const filters = (
    <form method="get" className="flex flex-wrap items-end gap-3">
      <input name="q" defaultValue={sp.q} placeholder="Tenant, unit, PAY- or receipt no." className="h-11 min-w-56 flex-1 rounded-full bg-white/80 px-4 text-sm shadow-card outline-none" aria-label="Search" />
      <select name="period" defaultValue={sp.period ?? ""} className="h-11 rounded-full bg-white/80 px-4 text-sm shadow-card" aria-label="Period">{PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <select name="status" defaultValue={sp.status ?? ""} className="h-11 rounded-full bg-white/80 px-4 text-sm shadow-card" aria-label="Status">{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <select name="method" defaultValue={sp.method ?? ""} className="h-11 rounded-full bg-white/80 px-4 text-sm shadow-card" aria-label="Method"><option value="">Any method</option>{PAYMENT_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABELS[m]}</option>)}</select>
      <label className="flex items-center gap-2 text-sm text-muted">From <input type="date" name="from" defaultValue={sp.from} className="h-11 rounded-full bg-white/80 px-3 shadow-card" /></label>
      <label className="flex items-center gap-2 text-sm text-muted">To <input type="date" name="to" defaultValue={sp.to} className="h-11 rounded-full bg-white/80 px-3 shadow-card" /></label>
      <button className={buttonClass("navy", "md")}>Filter</button>
      {filtered && <Link href="/payments/history" className="text-sm text-coral-600">Clear</Link>}
    </form>
  );

  return (
    <Screen
      title="Transaction History"
      subtitle="All rent and related transactions."
      back="/payments"
      actions={<>
        {canExport && data.total > 0 && <a href={`/payments/export?${qs({ page: undefined })}`} className={buttonClass("secondary", "md")}><Download className="size-4" /> Export CSV</a>}
        {canRecord && <ButtonLink href="/payments/new" icon={<Plus className="size-5" />}>Record Payment</ButtonLink>}
      </>}
    >
      {/* ── Phone (mockup 12) ── */}
      <div className="lg:hidden">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-[26px] font-semibold text-navy-900">Payment History</h2>
            <p className="text-muted">{data.total} {data.total === 1 ? "transaction" : "transactions"}{filtered ? " match" : ""}</p>
          </div>
          <details className="relative">
            <summary className="list-none rounded-full p-2 hover:bg-lavender-100" aria-label="Filter payments"><svg viewBox="0 0 24 24" className="size-6 text-navy-900" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg></summary>
            <form method="get" className="absolute right-0 z-20 mt-2 w-72 space-y-3 rounded-3xl bg-white p-4 shadow-card">
              <input name="q" defaultValue={sp.q} placeholder="Tenant, unit or receipt" className="h-11 w-full rounded-full bg-field px-4 text-sm outline-none" />
              <select name="period" defaultValue={sp.period ?? ""} className="h-11 w-full rounded-full bg-field px-4 text-sm">{PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              <select name="status" defaultValue={sp.status ?? ""} className="h-11 w-full rounded-full bg-field px-4 text-sm">{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              <button className={buttonClass("primary", "md", "w-full")}>Apply</button>
            </form>
          </details>
        </div>
        <div className="mt-4">
          {data.total === 0 ? empty : groups.filter((g) => g.items.length).map((g) => (
            <section key={g.title} className="mt-4">
              <h3 className="mb-3 text-xl font-semibold text-navy-900">{g.title}</h3>
              <ul className="space-y-3">{g.items.map((p) => <li key={p.id}><PaymentRow p={p} badge={paymentBadge(p)} /></li>)}</ul>
            </section>
          ))}
        </div>
        <Pager page={page} pages={data.pages} qs={qs} />
        {canRecord && <Fab href="/payments/new" label="Record payment" />}
      </div>

      {/* ── Desktop ── */}
      <div className="hidden lg:block">
        <div className="mb-5 flex items-center justify-between gap-4"><PillTabs items={paymentTabs("history")} /></div>
        <div className="mb-5">{filters}</div>
        <Card>
          <div className="mb-3 flex items-center justify-between text-sm text-muted">
            <span>{data.total} {data.total === 1 ? "transaction" : "transactions"}</span>
            <span>Completed total: <b className="text-navy-900">{formatRWF(data.completedSum)}</b></span>
          </div>
          {data.total === 0 ? empty : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-muted"><th className="pb-3 font-normal">Reference</th><th className="pb-3 font-normal">Tenant</th><th className="pb-3 font-normal">Property / Unit</th><th className="pb-3 font-normal">Method</th><th className="pb-3 font-normal">Date</th><th className="pb-3 font-normal">Amount</th><th className="pb-3 font-normal">Receipt</th><th className="pb-3 font-normal">Status</th></tr></thead>
                <tbody>
                  {data.items.map((p) => (
                    <tr key={p.id} className="border-t border-lavender-200">
                      <td className="py-3"><Link href={`/payments/${p.id}`} className="font-medium text-navy-900 hover:text-coral-600">{p.reference}</Link></td>
                      <td className="py-3"><Link href={`/payments/${p.id}`} className="flex items-center gap-2.5 hover:opacity-80"><Avatar name={p.tenant.fullName} src={p.tenant.photoUrl} size={32} /><span className="font-medium text-navy-900">{p.tenant.fullName}</span></Link></td>
                      <td className="py-3 text-navy-900">{p.lease.property.name} · {p.lease.unit.name}</td>
                      <td className="py-3 text-muted">{METHOD_LABELS[p.method]}{p.transactionRef ? <span className="block text-xs">{p.transactionRef}</span> : null}</td>
                      <td className="py-3 whitespace-nowrap text-muted">{formatDate(p.paidAt)}</td>
                      <td className="py-3 font-semibold whitespace-nowrap text-navy-900">{formatRWF(p.amount)}</td>
                      <td className="py-3 text-muted">{p.receipt?.number ?? "—"}</td>
                      <td className="py-3"><PayBadge status={paymentBadge(p)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pager page={page} pages={data.pages} qs={qs} />
        </Card>
      </div>
    </Screen>
  );
}

function Pager({ page, pages, qs }: { page: number; pages: number; qs: (e: Record<string, string | undefined>) => string }) {
  if (pages <= 1) return null;
  return (
    <nav className="mt-6 flex items-center justify-center gap-4 text-sm" aria-label="Pages">
      {page > 1 ? <Link href={`/payments/history?${qs({ page: String(page - 1) })}`} className="text-coral-600">← Newer</Link> : <span className="text-subtle">← Newer</span>}
      <span className="text-muted">Page {page} of {pages}</span>
      {page < pages ? <Link href={`/payments/history?${qs({ page: String(page + 1) })}`} className="text-coral-600">Older →</Link> : <span className="text-subtle">Older →</span>}
    </nav>
  );
}
