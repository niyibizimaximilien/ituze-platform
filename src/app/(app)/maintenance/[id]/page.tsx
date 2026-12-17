import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, CalendarDays, Check, Coins, Flag, Home, Layers, NotebookText, Phone, Receipt, User } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/misc";
import { AddPhotosForm, AssignForm, StatusForm } from "@/components/forms/maintenance-forms";
import { CategoryIcon, MaintBadge, PriorityBadge, statusLabel } from "@/components/maintenance/bits";
import { cn } from "@/lib/cn";
import { formatDate, formatRWF } from "@/lib/format";
import { NotFoundError } from "@/server/auth/context";
import { requireActor } from "@/server/auth/current";
import { CATEGORY_LABELS, getRequest, listTechnicians, nextStatuses, type Category, type MStatus } from "@/server/services/maintenance";
import { addPhotosAction, assignAction, updateStatusAction } from "../actions";

export const metadata = { title: "Request Details" };

const dt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kigali" });
const short = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kigali" });

type Search = { created?: string; assigned?: string; updated?: string; photos?: string };

export default async function RequestDetailsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> }) {
  const actor = await requireActor("maintenance.view", "maintenance.work");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const data = await getRequest(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const { request: r, technician, timeline, isMine, reportedBy } = data;
  const manager = actor.permissions.has("maintenance.assign");
  const worker = isMine && actor.permissions.has("maintenance.work");
  const status = r.status as MStatus;
  const options = nextStatuses(status).filter((s) => manager || (worker && (s === "IN_PROGRESS" || s === "COMPLETED")));
  const technicians = manager ? await listTechnicians(actor) : [];
  const canPhotos = manager || isMine || actor.permissions.has("maintenance.create");
  const canBook = actor.permissions.has("expenses.record") && r.expenses.length === 0;

  // Reported → Assigned → Completed tracker with real times from the update log.
  const at = (s: MStatus[]) => timeline.find((u) => s.includes(u.toStatus as MStatus))?.createdAt ?? null;
  const steps = [
    { label: "Reported", time: r.reportedAt, done: true },
    { label: "Assigned", time: technician?.since ?? at(["ASSIGNED", "IN_PROGRESS"]), done: ["ASSIGNED", "IN_PROGRESS", "COMPLETED"].includes(status) },
    { label: status === "REJECTED" ? "Rejected" : "Completed", time: status === "COMPLETED" ? r.completedAt : status === "REJECTED" ? at(["REJECTED"]) : null, done: status === "COMPLETED" || status === "REJECTED" },
  ];
  const current = steps.findIndex((s) => !s.done);
  const tracker = (
    <ol className="flex items-start">
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex flex-1 flex-col items-center text-center">
          {i > 0 && <span className={cn("absolute top-4 right-1/2 h-0.5 w-full -translate-y-1/2", s.done || i === current ? "bg-coral-500" : "bg-lavender-300")} aria-hidden />}
          <span className={cn("relative z-10 inline-flex size-8 items-center justify-center rounded-full border-2", s.done ? "border-coral-500 bg-coral-500 text-white" : i === current ? "border-coral-500 bg-white" : "border-lavender-300 bg-white")}>
            {s.done ? <Check className="size-4" /> : i === current ? <span className="size-3 rounded-full bg-coral-500" /> : null}
          </span>
          <span className="mt-2 text-sm font-medium text-navy-900">{s.label}</span>
          <span className="text-xs text-muted">{s.time ? short.format(s.time) : "—"}</span>
        </li>
      ))}
    </ol>
  );
  const photos = r.documents.length > 0 && (
    <div className="grid grid-cols-3 gap-2">
      {r.documents.map((d) => (
        <a key={d.id} href={`/files/${d.storageKey}`} target="_blank" className="block overflow-hidden rounded-2xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/files/${d.storageKey}`} alt={d.fileName} className="aspect-square w-full object-cover" loading="lazy" />
        </a>
      ))}
    </div>
  );
  const notices = (
    <>
      {sp.created && <Notice>Request {r.code} logged.{manager ? " Assign a technician when you're ready." : " A manager will review it."}</Notice>}
      {sp.assigned && <Notice>Technician assigned.</Notice>}
      {sp.updated && <Notice>Status updated to {statusLabel(status)}.{r.expenses.length && status === "COMPLETED" ? ` Cost booked as expense ${r.expenses[0].code}.` : ""}</Notice>}
      {sp.photos && <Notice>Photos added.</Notice>}
    </>
  );
  const actions = (
    <div className="space-y-5">
      {options.length > 0 && <StatusForm action={updateStatusAction.bind(null, r.id)} options={options} canBook={canBook} />}
      {manager && status !== "COMPLETED" && status !== "REJECTED" && <div className="border-t border-lavender-200 pt-5"><AssignForm action={assignAction.bind(null, r.id)} technicians={technicians} current={technician?.membershipId} /></div>}
      {canPhotos && <div className="border-t border-lavender-200 pt-5"><p className="mb-2 text-sm font-medium text-navy-900">Add photos</p><AddPhotosForm action={addPhotosAction.bind(null, r.id)} /></div>}
    </div>
  );
  const unitLine = r.unit ? `Unit ${r.unit.name} · ${r.property.name}` : `${r.property.name} · common area`;

  return (
    <Screen title={r.title} mobileTitle="Request Details" subtitle={`${r.code} · ${unitLine}`} back="/maintenance" mobileSearch={false}
      actions={<><PriorityBadge priority={r.priority} className="px-4 py-2 text-sm" /><MaintBadge status={status} className="px-4 py-2 text-sm" /></>}>
      {notices}

      {/* ── Phone (mockup 19) ── */}
      <div className="lg:hidden">
        <div className="flex items-center gap-4">
          <CategoryIcon category={r.category} size="lg" />
          <div className="min-w-0 flex-1"><p className="text-xl font-semibold text-navy-900">{r.title}</p><p className="text-muted">Maintenance Request</p></div>
          <Badge tone="coral" className="text-sm">#{r.code}</Badge>
        </div>
        <div className="mt-5 space-y-3">
          <Row icon={Home} tone="violet" title="Unit" caption={unitLine} />
          {r.tenant && <Row avatar={<Avatar name={r.tenant.fullName} src={r.tenant.photoUrl} size={48} />} title="Tenant" caption={r.tenant.fullName} call={r.tenant.phone} />}
          <Row icon={CalendarDays} tone="blue" title="Request Date" caption={dt.format(r.reportedAt)} />
          <Row avatar={technician ? <Avatar name={technician.fullName} src={technician.avatarUrl} size={48} /> : undefined} icon={technician ? undefined : User} tone="lavender" title="Assigned Technician" caption={technician?.fullName ?? "Not assigned yet"} call={technician?.phone} />
          <Row icon={Flag} tone="amber" title="Priority" value={<PriorityBadge priority={r.priority} className="text-sm" />} />
          <Row icon={Layers} tone="green" title="Status" value={<MaintBadge status={status} className="text-sm" />} />
          <Row icon={NotebookText} tone="lavender" title="Notes" caption={r.description || "No description."} wrap />
          {(r.estimatedCost != null || r.actualCost != null) && <Row icon={Coins} tone="coral" title={r.actualCost != null ? "Final cost" : "Estimated cost"} value={<span className="font-semibold text-navy-900">{formatRWF(r.actualCost ?? r.estimatedCost)}</span>} />}
        </div>
        {photos && <div className="mt-5">{photos}</div>}
        <div className="mt-7">{tracker}</div>
        {(options.length > 0 || manager || canPhotos) && (
          <details className="mt-7 rounded-3xl bg-white/70 p-4">
            <summary className="flex h-14 cursor-pointer list-none items-center justify-center gap-2 rounded-full bg-coral-500 text-lg font-medium text-white">Update Status →</summary>
            <div className="mt-4">{actions}</div>
          </details>
        )}
        <History timeline={timeline} />
      </div>

      {/* ── Desktop (mockup 22 side panel, full page) ── */}
      <div className="hidden lg:grid lg:grid-cols-[1fr_380px] lg:gap-6">
        <div className="min-w-0 space-y-6">
          <Card>
            <div className="flex items-start gap-4">
              <CategoryIcon category={r.category} size="lg" />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted">{CATEGORY_LABELS[r.category as Category] ?? r.category} · {r.code}</p>
                <p className="mt-1 text-[15px] whitespace-pre-line text-navy-900">{r.description || "No description."}</p>
              </div>
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-4 text-sm 2xl:grid-cols-3">
              <Fact icon={Building2} label="Property"><Link href={`/properties/${r.property.id}`} className="hover:text-coral-600">{r.property.name}</Link></Fact>
              <Fact icon={Home} label="Unit">{r.unit ? <Link href={`/units/${r.unit.id}`} className="hover:text-coral-600">{r.unit.name}</Link> : "Common area"}</Fact>
              <Fact icon={User} label="Tenant">{r.tenant ? <Link href={`/tenants/${r.tenant.id}`} className="hover:text-coral-600">{r.tenant.fullName}</Link> : "—"}</Fact>
              <Fact icon={CalendarDays} label="Requested on">{dt.format(r.reportedAt)}{reportedBy ? ` by ${reportedBy}` : ""}</Fact>
              <Fact icon={User} label="Technician">{technician ? `${technician.fullName}${technician.phone ? ` · ${technician.phone}` : ""}` : "Not assigned"}</Fact>
              <Fact icon={Coins} label="Cost">{r.actualCost != null ? `${formatRWF(r.actualCost)} (final)` : r.estimatedCost != null ? `${formatRWF(r.estimatedCost)} (estimate)` : "—"}</Fact>
              {r.rejectedReason && <Fact icon={NotebookText} label="Rejected">{r.rejectedReason}</Fact>}
            </dl>
            <div className="mt-8">{tracker}</div>
          </Card>
          <Card>
            <CardHeader title={`Photos (${r.documents.length})`} />
            {photos || <p className="text-sm text-muted">No photos yet.</p>}
          </Card>
          {r.expenses.length > 0 && (
            <Card>
              <CardHeader title="Costs booked" />
              <ul className="divide-y divide-lavender-200">
                {r.expenses.map((e) => (
                  <li key={e.id}><Link href={`/expenses/${e.id}`} className="flex items-center gap-3 py-3 hover:opacity-80"><Receipt className="size-4 text-coral-500" /><span className="flex-1 font-medium text-navy-900">{e.code} · {formatDate(e.paidAt)}</span><span className="font-semibold text-navy-900">{formatRWF(e.amount)}</span><StatusBadge status={e.status === "APPROVED" ? "APPROVED" : e.status} /></Link></li>
                ))}
              </ul>
            </Card>
          )}
          <Card><CardHeader title="History" /><History timeline={timeline} bare /></Card>
        </div>
        <div className="space-y-6 self-start">
          {(options.length > 0 || manager || canPhotos) && <Card><CardHeader title="Update this request" />{actions}</Card>}
        </div>
      </div>
    </Screen>
  );
}

function History({ timeline, bare }: { timeline: { id: string; fromStatus: string | null; toStatus: string; note: string | null; createdAt: Date; by: string | null }[]; bare?: boolean }) {
  const list = (
    <ol className="space-y-4">
      {[...timeline].reverse().map((u) => (
        <li key={u.id} className="border-l-2 border-lavender-300 pl-4">
          <p className="text-sm font-medium text-navy-900">{u.fromStatus ? `${statusLabel(u.fromStatus)} → ${statusLabel(u.toStatus)}` : "Reported"}</p>
          {u.note && <p className="text-sm text-muted">{u.note}</p>}
          <p className="text-xs text-subtle">{dt.format(u.createdAt)}{u.by ? ` · ${u.by}` : ""}</p>
        </li>
      ))}
    </ol>
  );
  return bare ? list : <section className="mt-7"><h2 className="mb-3 text-xl font-semibold text-navy-900">History</h2>{list}</section>;
}

function Row({ icon, avatar, tone = "lavender", title, caption, value, call, wrap }: { icon?: typeof Home; avatar?: React.ReactNode; tone?: Tone; title: string; caption?: string; value?: React.ReactNode; call?: string | null; wrap?: boolean }) {
  return (
    <div className="flex items-center gap-4 rounded-3xl bg-lavender-100/80 px-4 py-3">
      {avatar ?? (icon && <IconTile icon={icon} tone={tone} className={wrap ? "self-start" : undefined} />)}
      <span className="min-w-0 flex-1"><span className="block text-[17px] font-semibold text-navy-900">{title}</span>{caption && <span className={wrap ? "block text-sm text-muted" : "block truncate text-sm text-muted"}>{caption}</span>}</span>
      {value}
      {call && <a href={`tel:${call}`} aria-label={`Call ${caption}`} className="inline-flex size-10 items-center justify-center rounded-full bg-coral-100 text-coral-500"><Phone className="size-5" /></a>}
    </div>
  );
}

function Fact({ icon: Icon, label, children }: { icon: typeof Home; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-lavender-600" />
      <div><dt className="text-muted">{label}</dt><dd className="font-medium break-words text-navy-900">{children}</dd></div>
    </div>
  );
}
