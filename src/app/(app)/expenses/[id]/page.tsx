import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, CalendarDays, Check, CreditCard, FileText, Home, Layers, NotebookText, Pencil, Store, User, Wrench } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/misc";
import { ActionButton, ReasonForm } from "@/components/forms/action-forms";
import { ExpenseBadge, ExpenseIcon } from "@/components/expenses/bits";
import { formatDate, formatRWF } from "@/lib/format";
import { NotFoundError } from "@/server/auth/context";
import { requireActor } from "@/server/auth/current";
import { getExpense } from "@/server/services/expenses";
import { METHOD_LABELS } from "@/server/services/payments";
import { approveExpenseAction, rejectExpenseAction, voidExpenseAction } from "../actions";

export const metadata = { title: "Expense Details" };

const dt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kigali" });

type Search = { created?: string; saved?: string; approved?: string; rejected?: string; voided?: string };

export default async function ExpenseDetailsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> }) {
  const actor = await requireActor("expenses.view");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const data = await getExpense(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const { expense: e, recordedBy, approvedBy } = data;
  const approver = actor.permissions.has("expenses.approve");
  const canEdit = e.status === "PENDING" && actor.permissions.has("expenses.record") && (approver || e.recordedById === actor.userId);
  const method = e.method ? (METHOD_LABELS as Record<string, string>)[e.method] ?? e.method : null;
  const receipt = e.documents[0];
  const isImage = receipt?.mimeType.startsWith("image/");
  const where = e.property ? `${e.property.name}${e.unit ? ` · Unit ${e.unit.name}` : ""}` : "All properties (company-wide)";

  const notices = (
    <>
      {sp.created && <Notice>Expense {e.code} recorded{e.status === "PENDING" ? " and waiting for approval" : ""}.</Notice>}
      {sp.saved && <Notice>Changes saved.</Notice>}
      {sp.approved && <Notice>Expense approved. It now counts in reports.</Notice>}
      {sp.rejected && <Notice>Expense rejected.</Notice>}
      {sp.voided && <Notice>Expense voided. It no longer counts in reports.</Notice>}
    </>
  );
  const decide = (
    <div className="space-y-3">
      {approver && e.status === "PENDING" && <ActionButton action={approveExpenseAction.bind(null, e.id)} label="Approve Expense" icon={<Check className="size-5" />} />}
      {canEdit && <ButtonLink href={`/expenses/${e.id}/edit`} variant="secondary" className="w-full" icon={<Pencil className="size-4" />}>Edit</ButtonLink>}
      {approver && e.status === "PENDING" && <ReasonForm action={rejectExpenseAction.bind(null, e.id)} summary="Reject this expense" label="Reject Expense" placeholder="Why is it rejected?" />}
      {approver && e.status === "APPROVED" && <ReasonForm action={voidExpenseAction.bind(null, e.id)} summary="Void this expense" label="Void Expense" placeholder="Why is it voided? (e.g. recorded twice)" help="Voiding keeps the record but removes it from totals and reports." />}
    </div>
  );
  const hasDecide = (approver && (e.status === "PENDING" || e.status === "APPROVED")) || canEdit;
  const receiptBlock = receipt ? (
    isImage ? (
      <a href={`/files/${receipt.storageKey}`} target="_blank" className="block overflow-hidden rounded-2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/files/${receipt.storageKey}`} alt={receipt.fileName} className="max-h-96 w-full object-contain bg-lavender-100" loading="lazy" />
      </a>
    ) : <a href={`/files/${receipt.storageKey}`} target="_blank" className="inline-flex items-center gap-2 text-coral-600"><FileText className="size-4" />{receipt.fileName}</a>
  ) : null;

  return (
    <Screen title={e.title} mobileTitle="Expense Details" subtitle={`${e.code} · ${where}`} back="/expenses" mobileSearch={false}
      actions={<ExpenseBadge status={e.status} className="px-4 py-2 text-sm" />}>
      {notices}

      {/* ── Phone ── */}
      <div className="lg:hidden">
        <div className="rounded-[1.75rem] bg-navy-900 p-5 text-white">
          <div className="flex items-center gap-3">
            <ExpenseIcon category={e.category.key} className="size-12 rounded-2xl" />
            <div className="min-w-0 flex-1"><p className="truncate text-lg font-semibold">{e.title}</p><p className="text-sm text-lavender-300">{e.category.name} · {e.code}</p></div>
          </div>
          <p className="mt-5 text-sm text-lavender-300">Amount</p>
          <p className="text-3xl font-semibold">{formatRWF(e.amount)}</p>
          <div className="mt-3"><ExpenseBadge status={e.status} /></div>
        </div>
        <div className="mt-5 space-y-3">
          <Row icon={CalendarDays} tone="blue" title="Paid on" caption={formatDate(e.paidAt)} />
          <Row icon={Building2} tone="violet" title="Property" caption={where} />
          {e.vendor && <Row icon={Store} tone="amber" title="Vendor" caption={e.vendor} />}
          {method && <Row icon={CreditCard} tone="green" title="Payment method" caption={method} />}
          {e.maintenance && <Row icon={Wrench} tone="coral" title="Repair" caption={`${e.maintenance.code} · ${e.maintenance.title}`} href={`/maintenance/${e.maintenance.id}`} />}
          {e.description && <Row icon={NotebookText} tone="lavender" title="Notes" caption={e.description} wrap />}
          <Row icon={User} tone="lavender" title="Recorded by" caption={`${recordedBy ?? "—"} · ${dt.format(e.createdAt)}`} />
          {approvedBy && e.approvedAt && <Row icon={Check} tone="green" title={e.status === "REJECTED" ? "Rejected by" : "Approved by"} caption={`${approvedBy} · ${dt.format(e.approvedAt)}`} />}
          {e.rejectedReason && <Row icon={NotebookText} tone="coral" title={e.status === "VOID" ? "Why it was voided" : "Why it was rejected"} caption={e.rejectedReason} wrap />}
        </div>
        {receiptBlock && <section className="mt-6"><h2 className="mb-3 text-lg font-semibold text-navy-900">Receipt</h2>{receiptBlock}</section>}
        {hasDecide && <div className="mt-6">{decide}</div>}
      </div>

      {/* ── Desktop ── */}
      <div className="hidden lg:grid lg:grid-cols-[1fr_380px] lg:gap-6">
        <div className="min-w-0 space-y-6">
          <Card>
            <div className="flex items-start gap-4">
              <ExpenseIcon category={e.category.key} className="size-14 rounded-2xl" />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted">{e.category.name} · {e.code}</p>
                <p className="mt-1 text-3xl font-semibold text-navy-900">{formatRWF(e.amount)}</p>
              </div>
              <ExpenseBadge status={e.status} className="px-4 py-2 text-sm" />
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-4 text-sm 2xl:grid-cols-3">
              <Fact icon={CalendarDays} label="Paid on">{formatDate(e.paidAt)}</Fact>
              <Fact icon={Building2} label="Property">{e.property ? <Link href={`/properties/${e.property.id}`} className="hover:text-coral-600">{e.property.name}</Link> : "All properties"}</Fact>
              <Fact icon={Home} label="Unit">{e.unit ? <Link href={`/units/${e.unit.id}`} className="hover:text-coral-600">{e.unit.name}</Link> : "—"}</Fact>
              <Fact icon={Store} label="Vendor">{e.vendor ?? "—"}</Fact>
              <Fact icon={CreditCard} label="Payment method">{method ?? "—"}</Fact>
              <Fact icon={Wrench} label="Repair">{e.maintenance ? <Link href={`/maintenance/${e.maintenance.id}`} className="hover:text-coral-600">{e.maintenance.code} · {e.maintenance.title}</Link> : "—"}</Fact>
              <Fact icon={User} label="Recorded by">{recordedBy ?? "—"} · {dt.format(e.createdAt)}</Fact>
              {approvedBy && e.approvedAt && <Fact icon={Check} label={e.status === "REJECTED" ? "Rejected by" : "Approved by"}>{approvedBy} · {dt.format(e.approvedAt)}</Fact>}
              <Fact icon={Layers} label="Category">{e.category.name}</Fact>
              {e.rejectedReason && <Fact icon={NotebookText} label="Reason">{e.rejectedReason}</Fact>}
            </dl>
            {e.description && <div className="mt-6 rounded-2xl bg-lavender-100/70 p-4 text-sm whitespace-pre-line text-navy-900">{e.description}</div>}
          </Card>
          <Card><CardHeader title="Receipt" />{receiptBlock ?? <p className="text-sm text-muted">No receipt attached.</p>}</Card>
        </div>
        <div className="space-y-6 self-start">
          {hasDecide ? <Card><CardHeader title={e.status === "PENDING" ? "Review this expense" : "Actions"} />{decide}</Card>
            : <Card><p className="text-sm text-muted">{e.status === "PENDING" ? "Waiting for a manager with approval rights." : "No further action needed."}</p></Card>}
        </div>
      </div>
    </Screen>
  );
}

function Row({ icon, tone = "lavender", title, caption, wrap, href }: { icon: typeof Home; tone?: Tone; title: string; caption: string; wrap?: boolean; href?: string }) {
  const body = (
    <>
      <IconTile icon={icon} tone={tone} className={wrap ? "self-start" : undefined} />
      <span className="min-w-0 flex-1"><span className="block text-[17px] font-semibold text-navy-900">{title}</span><span className={wrap ? "block text-sm whitespace-pre-line text-muted" : "block truncate text-sm text-muted"}>{caption}</span></span>
    </>
  );
  const cls = "flex items-center gap-4 rounded-3xl bg-lavender-100/80 px-4 py-3";
  return href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

function Fact({ icon: Icon, label, children }: { icon: typeof Home; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-lavender-600" />
      <div><dt className="text-muted">{label}</dt><dd className="font-medium break-words text-navy-900">{children}</dd></div>
    </div>
  );
}
