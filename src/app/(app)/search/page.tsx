import Link from "next/link";
import { Building2, CreditCard, FileText, LayoutGrid, Receipt, Search, Users, Wrench, type LucideIcon } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import { EmptyState } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/badge";
import { formatDate, formatRWF } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { requireActor } from "@/server/auth/current";
import { globalSearch } from "@/server/services/search";

export const metadata = { title: "Search" };

type Row = { href: string; title: string; caption: string; right?: React.ReactNode; avatar?: React.ReactNode };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const actor = await requireActor();
  const { q = "" } = await searchParams;
  const r = await globalSearch(actor, q);
  const groups: { title: string; icon: LucideIcon; tone: Tone; rows: Row[] }[] = r ? [
    { title: "Tenants", icon: Users, tone: "blue" as Tone, rows: r.tenants.map((t) => ({ href: `/tenants/${t.id}`, title: t.fullName, caption: `${t.code} · ${formatPhone(t.phone)}`, avatar: <Avatar name={t.fullName} src={t.photoUrl} size={40} round /> })) },
    { title: "Properties", icon: Building2, tone: "violet" as Tone, rows: r.properties.map((p) => ({ href: `/properties/${p.id}`, title: p.name, caption: [p.code, p.sector, p.district].filter(Boolean).join(" · ") })) },
    { title: "Units", icon: LayoutGrid, tone: "coral" as Tone, rows: r.units.map((u) => ({ href: `/units/${u.id}`, title: `Unit ${u.name}`, caption: `${u.code} · ${u.property.name}`, right: <StatusBadge status={u.status} /> })) },
    { title: "Leases", icon: FileText, tone: "amber" as Tone, rows: r.leases.map((l) => ({ href: `/leases/${l.id}`, title: l.code, caption: `${l.tenant.fullName} · Unit ${l.unit.name}`, right: <StatusBadge status={l.status} /> })) },
    { title: "Payments", icon: CreditCard, tone: "green" as Tone, rows: r.payments.map((p) => ({ href: `/payments/${p.id}`, title: `${p.reference} · ${formatRWF(p.amount)}`, caption: `${p.tenant.fullName} · ${formatDate(p.paidAt)}`, right: <StatusBadge status={p.status} /> })) },
    { title: "Repairs", icon: Wrench, tone: "coral" as Tone, rows: r.repairs.map((m) => ({ href: `/maintenance/${m.id}`, title: m.title, caption: `${m.code} · ${m.property.name}` })) },
    { title: "Expenses", icon: Receipt, tone: "lavender" as Tone, rows: r.expenses.map((e) => ({ href: `/expenses/${e.id}`, title: e.title, caption: `${e.code} · ${formatRWF(e.amount)}` })) },
  ].filter((g) => g.rows.length > 0) : [];
  const form = (
    <form action="/search" className="flex h-14 items-center gap-3 rounded-full bg-white/90 px-5 shadow-card">
      <Search className="size-5 text-muted" />
      <input name="q" defaultValue={q} autoFocus placeholder="Tenant, phone, unit, LSE-, PAY-, receipt, MR-, EXP-…" className="h-full flex-1 bg-transparent text-[16px] outline-none" aria-label="Search" />
    </form>
  );
  return (
    <Screen title="Search" subtitle={r ? `${r.total} ${r.total === 1 ? "result" : "results"} for “${r.q}”` : "Find tenants, properties, payments and more."} mobileSearch={false}>
      <div className="mb-6 lg:max-w-2xl">{form}</div>
      {!r ? <EmptyState icon={Search} title="Type at least 2 letters" body="Search by name, phone number, unit, or any reference like LSE-0004, PAY-000123, RCPT-, MR- or EXP-." />
        : r.total === 0 ? <EmptyState icon={Search} title="Nothing found" body="Check the spelling, or try part of a name or a reference number." />
        : (
          <div className="grid gap-6 xl:grid-cols-2">
            {groups.map((g) => (
              <Card key={g.title}>
                <div className="mb-3 flex items-center gap-3"><IconTile icon={g.icon} tone={g.tone} size="sm" /><h2 className="text-lg font-semibold text-navy-900">{g.title}</h2><span className="text-sm text-muted">{g.rows.length}{g.rows.length === 6 ? "+" : ""}</span></div>
                <ul className="divide-y divide-lavender-200">
                  {g.rows.map((row) => (
                    <li key={row.href}><Link href={row.href} className="flex items-center gap-3 py-2.5 hover:opacity-80">{row.avatar}<span className="min-w-0 flex-1"><span className="block truncate font-medium text-navy-900">{row.title}</span><span className="block truncate text-sm text-muted">{row.caption}</span></span>{row.right}</Link></li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        )}
    </Screen>
  );
}
