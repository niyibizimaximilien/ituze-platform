import Link from "next/link";
import { Ban, RotateCcw, ShieldCheck, ShieldOff, type LucideIcon } from "lucide-react";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import { formatDate, timeAgo } from "@/lib/format";
import { PLATFORM_ACTION_LABELS, type PlatformAction } from "@/server/services/platform";

export type AuditEntry = {
  id: string;
  action: PlatformAction;
  createdAt: Date;
  actorName: string;
  ipAddress?: string | null;
  target: { type: string | null; id: string | null; name: string | null };
  reason: string | null;
};

const LOOK: Record<PlatformAction, { icon: LucideIcon; tone: Tone }> = {
  "platform.org.suspend": { icon: Ban, tone: "coral" },
  "platform.user.suspend": { icon: Ban, tone: "coral" },
  "platform.org.reactivate": { icon: RotateCcw, tone: "green" },
  "platform.user.reactivate": { icon: RotateCcw, tone: "green" },
  "platform.admin.grant": { icon: ShieldCheck, tone: "violet" },
  "platform.admin.revoke": { icon: ShieldOff, tone: "amber" },
};

function targetHref(t: AuditEntry["target"]) {
  if (!t.id) return null;
  return t.type === "Organization" ? `/admin/organizations/${t.id}` : t.type === "User" ? `/admin/users/${t.id}` : null;
}

/** Admin actions, newest first: what, to whom, by whom, why, when. */
export function AuditList({ entries, showIp = false }: { entries: AuditEntry[]; showIp?: boolean }) {
  return (
    <ul className="divide-y divide-lavender-200">
      {entries.map((e) => {
        const look = LOOK[e.action] ?? { icon: ShieldCheck, tone: "navy" as Tone };
        const href = targetHref(e.target);
        return (
          <li key={e.id} className="flex gap-3 py-3.5">
            <IconTile icon={look.icon} tone={look.tone} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] text-navy-900">
                <span className="font-semibold">{PLATFORM_ACTION_LABELS[e.action] ?? e.action}</span>
                {e.target.name && <> · {href ? <Link href={href} className="font-medium text-coral-600 hover:underline">{e.target.name}</Link> : e.target.name}</>}
              </p>
              {e.reason && <p className="mt-0.5 text-sm break-words text-navy-700">&ldquo;{e.reason}&rdquo;</p>}
              <p className="mt-0.5 text-xs text-muted">
                by {e.actorName} · <time dateTime={e.createdAt.toISOString()} title={formatDate(e.createdAt)}>{timeAgo(e.createdAt)}</time>
                {showIp && e.ipAddress && <> · {e.ipAddress}</>}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
