import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { PortalScreen, Panel, Fact, categoryIcon } from "@/components/portal/bits";
import { StatusBadge } from "@/components/ui/badge";
import { IconTile } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/misc";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatDate, timeAgo } from "@/lib/format";
import { NotFoundError } from "@/server/auth/context";
import { requireTenant } from "@/server/auth/current";
import { CATEGORY_LABELS, type Category } from "@/server/services/maintenance";
import { portalRepair } from "@/server/services/portal";

export const metadata = { title: "Repair" };

const STEPS = [
  { key: "sent", label: "Sent", statuses: ["SUBMITTED", "PENDING_REVIEW"] },
  { key: "approved", label: "Approved", statuses: ["APPROVED"] },
  { key: "working", label: "Being fixed", statuses: ["ASSIGNED", "IN_PROGRESS"] },
  { key: "done", label: "Done", statuses: ["COMPLETED"] },
];
const STATUS_TEXT: Record<string, string> = {
  SUBMITTED: "Sent to your manager", PENDING_REVIEW: "Being reviewed", APPROVED: "Approved", ASSIGNED: "Technician assigned",
  IN_PROGRESS: "Work started", COMPLETED: "Fixed", REJECTED: "Turned down",
};
const PRIORITY: Record<string, string> = { LOW: "Can wait", MEDIUM: "Soon", HIGH: "Urgent", URGENT: "Emergency" };

export default async function RepairPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> }) {
  const ctx = await requireTenant();
  const { id } = await params;
  const sp = await searchParams;
  const d = await portalRepair(ctx, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!d) notFound();
  const r = d.request;
  const at = STEPS.findIndex((s) => s.statuses.includes(r.status));
  const rejected = r.status === "REJECTED";

  return (
    <PortalScreen title={r.title} mobileTitle="Repair" subtitle={`${r.code} · reported ${formatDate(r.reportedAt)}`} back="/portal/repairs">
      {sp.sent && <Notice>Sent. Your manager has your request and you&apos;ll be notified at each step.</Notice>}
      <div className="grid gap-4 lg:grid-cols-[1fr_360px] lg:gap-6">
        <div className="space-y-4">
          <Panel>
            <div className="flex items-start gap-3">
              <IconTile icon={categoryIcon(r.category)} tone={rejected ? "lavender" : r.status === "COMPLETED" ? "green" : "violet"} />
              <div className="min-w-0 flex-1">
                <p className="text-lg leading-snug font-semibold text-navy-900">{r.title}</p>
                <p className="text-sm text-muted">{CATEGORY_LABELS[r.category as Category] ?? r.category}{r.unit ? ` · ${r.unit.name}` : ""} · {r.property.name}</p>
              </div>
              <StatusBadge status={r.status === "SUBMITTED" ? "SUBMITTED_T" : r.status} />
            </div>
            {r.description && <p className="mt-3 rounded-2xl bg-lavender-100 p-3 text-sm whitespace-pre-line text-navy-900">{r.description}</p>}
          </Panel>

          {/* Progress */}
          <Panel title="Progress">
            {rejected ? (
              <div className="rounded-2xl bg-danger-50 p-3 text-sm text-danger-600">
                <p className="font-semibold">Your manager turned this request down.</p>
                {r.rejectedReason && <p className="mt-1">Reason: {r.rejectedReason}</p>}
              </div>
            ) : (
              <ol className="grid grid-cols-4 gap-1">
                {STEPS.map((s, i) => (
                  <li key={s.key} className="flex flex-col items-center text-center">
                    <span className={cn("h-2 w-full rounded-full", i <= at ? "bg-coral-500" : "bg-lavender-200")} />
                    <span className={cn("mt-2 text-xs", i <= at ? "font-semibold text-navy-900" : "text-muted")}>{s.label}</span>
                  </li>
                ))}
              </ol>
            )}
            <ul className="mt-4 space-y-3 border-t border-lavender-200 pt-4">
              {r.updates.map((u) => (
                <li key={u.id} className="flex items-center gap-3 text-sm">
                  <span className="size-2.5 shrink-0 rounded-full bg-coral-400" />
                  <span className="min-w-0 flex-1 text-navy-900">{STATUS_TEXT[u.toStatus] ?? u.toStatus}</span>
                  <span className="shrink-0 text-xs text-muted">{timeAgo(u.createdAt)}</span>
                </li>
              ))}
            </ul>
          </Panel>

          {r.documents.length > 0 && (
            <Panel title="Photos">
              <div className="grid grid-cols-3 gap-2 lg:grid-cols-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.documents.map((p) => <a key={p.id} href={`/files/${p.storageKey}`} target="_blank" rel="noreferrer"><img src={`/files/${p.storageKey}`} alt={p.fileName} className="aspect-square w-full rounded-2xl object-cover" /></a>)}
              </div>
            </Panel>
          )}
        </div>
        <div className="space-y-4">
          <Panel title="Details">
            <div className="divide-y divide-lavender-200">
              <Fact label="Reference" value={r.code} />
              <Fact label="Urgency" value={PRIORITY[r.priority] ?? r.priority} />
              <Fact label="Reported" value={formatDate(r.reportedAt)} />
              {d.technician && <Fact label="Technician" value={d.technician.name} />}
              {r.completedAt && <Fact label="Fixed on" value={formatDate(r.completedAt)} />}
            </div>
          </Panel>
          <Link href="/portal/messages" className={buttonClass("secondary", "md", "w-full")}><MessageSquare className="size-5" /> Message your manager</Link>
        </div>
      </div>
    </PortalScreen>
  );
}
