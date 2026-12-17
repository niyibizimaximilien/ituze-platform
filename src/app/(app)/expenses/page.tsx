import Link from "next/link";
import { CalendarDays, Coins, Layers, Plus, Receipt, Wallet } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, Fab } from "@/components/ui/misc";
import { StatCard, StatRow } from "@/components/ui/stat";
import { TrendArea } from "@/components/charts/finance-charts";
import { ExpenseBadge, ExpenseIcon } from "@/components/expenses/bits";
import { formatDate, formatRWF } from "@/lib/format";
import { requireActor } from "@/server/auth/current";
import { expenseFormOptions, expenseStats, listExpenses, monthBounds } from "@/server/services/expenses";
import { kigaliToday } from "@/lib/dates";

export const metadata = { title: "Expenses Management" };

type Search = { q?: string; status?: string; category?: string; property?: string; month?: string; page?: string };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const actor = await requireActor("expenses.view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? monthBounds(new Date(`${sp.month}-01T00:00:00Z`)) : null;
  const [stats, list, opts] = await Promise.all([
    expenseStats(actor),
    listExpenses(actor, { q: sp.q?.trim() || undefined, status: sp.status, categoryId: sp.category, propertyId: sp.property, from: month?.start, to: month?.end }, page, 25),
    expenseFormOptions(actor),
  ]);
  const canAdd = actor.permissions.has("expenses.record");
  const addBtn = canAdd && <ButtonLink href="/expenses/new" icon={<Plus className="size-5" />}>Add Expense</ButtonLink>;
  const filtered = !!(sp.q || sp.status || sp.category || sp.property || sp.month);
  const qs = (extra: Record<string, string | undefined>) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries({ ...sp, ...extra })) if (v) p.set(k, v); return p.toString(); };
  const thisMonthKey = kigaliToday().toISOString().slice(0, 7);
  const empty = <EmptyState icon={Receipt} title={filtered ? "No expenses match" : "No expenses yet"} body={filtered ? "Try other filters." : "Record bills, repairs and other costs to see where money goes."} action={!filtered && addBtn} />;

  return (
    <Screen title="Expenses Management" mobileTitle="Expenses" subtitle="Track and control all property-related expenses." actions={addBtn}>
      {/* ── Phone ── */}
      <div className="lg:hidden">
        <div className="space-y-3">
          <StatRow icon={CalendarDays} tone="coral" title="This Month" caption={stats.monthDelta == null ? "Approved spending" : `${stats.monthDelta >= 0 ? "+" : ""}${stats.monthDelta}% from last month`} value={formatRWF(stats.thisMonth)} href={`/expenses?month=${thisMonthKey}`} />
          <StatRow icon={Layers} tone="violet" title="This Year" caption={stats.ytdDelta == null ? `${stats.yearLabel} to date` : `${stats.ytdDelta >= 0 ? "+" : ""}${stats.ytdDelta}% vs last year`} value={formatRWF(stats.ytd)} />
          <StatRow icon={Wallet} tone="amber" title="Pending Approval" caption={`${stats.pendingCount} ${stats.pendingCount === 1 ? "expense" : "expenses"}`} value={formatRWF(stats.pendingAmount)} href="/expenses?status=PENDING" />
        </div>
        <section className="mt-6 rounded-3xl bg-white/70 p-4">
          <h2 className="mb-2 text-lg font-semibold text-navy-900">Monthly Spending</h2>
          <TrendArea data={stats.months} dataKey="amount" label="Spending" height={180} />
        </section>
        <h2 className="mt-6 text-xl font-semibold text-navy-900">Recent Expenses</h2>
        <div className="mt-3">
          {list.total === 0 ? empty : (
            <ul className="space-y-3">
              {list.items.map((e) => (
                <li key={e.id}>
                  <Link href={`/expenses/${e.id}`} className="flex items-center gap-3 rounded-3xl bg-lavender-100/80 px-3 py-3">
                    <ExpenseIcon category={e.category.key} className="size-12 rounded-2xl" />
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-navy-900">{e.title}</span><span className="block truncate text-sm text-muted">{e.property?.name ?? "All properties"} · {formatDate(e.paidAt)}</span></span>
                    <span className="shrink-0 text-right"><span className="block font-semibold text-navy-900">{formatRWF(e.amount)}</span><ExpenseBadge status={e.status} className="mt-1" /></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Pager page={page} pages={list.pages} qs={qs} />
        {canAdd && <Fab href="/expenses/new" label="Add expense" />}
      </div>

      {/* ── Desktop (mockup 26) ── */}
      <div className="hidden lg:block">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <StatCard icon={Coins} tone="coral" compact label={filtered ? "Total (filtered)" : "Total Expenses"} value={formatRWF(list.approvedSum)} caption={filtered ? "Approved, matching the filters" : "Approved, all time"} />
          <StatCard compact icon={CalendarDays} tone="violet" label="This Month" value={formatRWF(stats.thisMonth)} delta={stats.monthDelta} deltaLabel="from last month" />
          <StatCard compact icon={Layers} tone="blue" label="This Year" value={formatRWF(stats.ytd)} delta={stats.ytdDelta} deltaLabel="vs. same time last year" />
          <StatCard compact icon={Wallet} tone="amber" label="Pending Approval" value={formatRWF(stats.pendingAmount)} caption={`${stats.pendingCount} ${stats.pendingCount === 1 ? "expense" : "expenses"}`} highlight={stats.pendingCount > 0} />
        </div>
        <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_1fr]">
          <Card><CardHeader title="Monthly Spending" action={<span className="text-sm text-muted">Last 6 months</span>} /><TrendArea data={stats.months} dataKey="amount" label="Spending" /></Card>
          <Card>
            <CardHeader title="Expense Categories" action={<span className="text-sm text-muted">{stats.yearLabel}</span>} />
            {stats.categories.length === 0 ? <p className="py-6 text-sm text-muted">No approved expenses this year.</p> : (
              <ul className="space-y-3">
                {stats.categories.slice(0, 6).map((c) => (
                  <li key={c.id}>
                    <Link href={`/expenses?${qs({ category: c.id, page: undefined })}`} className="flex items-center gap-3 text-sm hover:opacity-80">
                      <ExpenseIcon category={c.key} />
                      <span className="min-w-0 flex-1 truncate text-navy-900">{c.name}</span>
                      <span className="w-10 text-right text-muted">{c.share}%</span>
                      <span className="h-2 w-24 overflow-hidden rounded-full bg-lavender-200"><span className="block h-full rounded-full bg-coral-500" style={{ width: `${c.share}%` }} /></span>
                      <span className="w-32 text-right font-medium text-navy-900">{formatRWF(c.amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Card className="mt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-navy-900">{filtered ? "Expenses" : "Recent Expenses"} <span className="text-sm font-normal text-muted">({list.total})</span></h2>
            <form method="get" className="flex flex-wrap items-center gap-2 text-sm">
              <input name="q" defaultValue={sp.q} placeholder="Search description, vendor, EXP-" className="h-10 w-56 rounded-full bg-white/80 px-4 shadow-card outline-none" aria-label="Search" />
              <select name="property" defaultValue={sp.property ?? ""} className="h-10 rounded-full bg-white/80 px-3 shadow-card" aria-label="Property"><option value="">All Properties</option><option value="none">Company-wide only</option>{opts.properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              <select name="category" defaultValue={sp.category ?? ""} className="h-10 rounded-full bg-white/80 px-3 shadow-card" aria-label="Category"><option value="">All categories</option>{opts.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              <select name="status" defaultValue={sp.status ?? ""} className="h-10 rounded-full bg-white/80 px-3 shadow-card" aria-label="Status"><option value="">Any status</option><option value="APPROVED">Approved</option><option value="PENDING">Pending</option><option value="REJECTED">Rejected</option><option value="VOID">Void</option></select>
              <input type="month" name="month" defaultValue={sp.month} className="h-10 rounded-full bg-white/80 px-3 shadow-card" aria-label="Month" />
              <button className={buttonClass("navy", "sm")}>Filter</button>
              {filtered && <Link href="/expenses" className="text-coral-600">Clear</Link>}
            </form>
          </div>
          {list.total === 0 ? empty : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-muted"><th className="pb-3 font-normal">#</th><th className="pb-3 font-normal">Description</th><th className="pb-3 font-normal">Category</th><th className="pb-3 font-normal">Property / Unit</th><th className="pb-3 font-normal">Vendor</th><th className="pb-3 font-normal">Date</th><th className="pb-3 font-normal">Amount</th><th className="pb-3 font-normal">Status</th></tr></thead>
                <tbody>
                  {list.items.map((e) => (
                    <tr key={e.id} className="border-t border-lavender-200">
                      <td className="py-3"><Link href={`/expenses/${e.id}`} className="font-medium text-navy-900 hover:text-coral-600">{e.code}</Link></td>
                      <td className="py-3"><Link href={`/expenses/${e.id}`} className="text-navy-900 hover:text-coral-600">{e.title}</Link>{e.maintenance && <span className="block text-xs text-muted">Repair {e.maintenance.code}</span>}</td>
                      <td className="py-3"><span className="inline-flex items-center gap-2 rounded-full bg-lavender-100 py-1 pr-3 pl-1"><ExpenseIcon category={e.category.key} className="size-6 rounded-full" /><span className="text-navy-900">{e.category.name}</span></span></td>
                      <td className="py-3 text-navy-900">{e.property?.name ?? "All properties"}{e.unit ? ` · ${e.unit.name}` : ""}</td>
                      <td className="py-3 text-muted">{e.vendor ?? "—"}</td>
                      <td className="py-3 whitespace-nowrap text-muted">{formatDate(e.paidAt)}</td>
                      <td className="py-3 font-semibold whitespace-nowrap text-navy-900">{formatRWF(e.amount)}</td>
                      <td className="py-3"><ExpenseBadge status={e.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pager page={page} pages={list.pages} qs={qs} />
        </Card>
      </div>
    </Screen>
  );
}

function Pager({ page, pages, qs }: { page: number; pages: number; qs: (e: Record<string, string | undefined>) => string }) {
  if (pages <= 1) return null;
  return (
    <nav className="mt-6 flex items-center justify-center gap-4 text-sm" aria-label="Pages">
      {page > 1 ? <Link href={`/expenses?${qs({ page: String(page - 1) })}`} className="text-coral-600">← Newer</Link> : <span className="text-subtle">← Newer</span>}
      <span className="text-muted">Page {page} of {pages}</span>
      {page < pages ? <Link href={`/expenses?${qs({ page: String(page + 1) })}`} className="text-coral-600">Older →</Link> : <span className="text-subtle">Older →</span>}
    </nav>
  );
}
