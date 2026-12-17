import Link from "next/link";
import { Bell, CheckCheck, CreditCard, MessageSquare, FileText, Receipt, Settings2, UserPlus, Wrench, type LucideIcon } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Card } from "@/components/ui/card";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import { EmptyState } from "@/components/ui/misc";
import { PillTabs } from "@/components/ui/tabs";
import { ActionButton } from "@/components/forms/action-forms";
import { cn } from "@/lib/cn";
import { timeAgo } from "@/lib/format";
import { kigaliToday } from "@/lib/dates";
import { requireActor } from "@/server/auth/current";
import { listNotifications } from "@/server/services/notifications";
import { markAllReadAction } from "./actions";

export const metadata = { title: "Notifications" };

const ICON: Record<string, { icon: LucideIcon; tone: Tone }> = {
  payment_pending: { icon: CreditCard, tone: "amber" }, payment_received: { icon: CreditCard, tone: "green" },
  lease_pending: { icon: FileText, tone: "violet" }, maintenance_new: { icon: Wrench, tone: "coral" }, maintenance_assigned: { icon: Wrench, tone: "violet" },
  maintenance_done: { icon: Wrench, tone: "green" }, expense_pending: { icon: Receipt, tone: "amber" }, expense_decided: { icon: Receipt, tone: "blue" }, team_joined: { icon: UserPlus, tone: "blue" },
  tenant_joined: { icon: UserPlus, tone: "green" }, message_new: { icon: MessageSquare, tone: "blue" },
};

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string }> }) {
  const actor = await requireActor();
  const sp = await searchParams;
  const unreadOnly = sp.tab === "unread";
  const page = Math.max(1, Number(sp.page) || 1);
  const { items, unread, pages, total } = await listNotifications(actor, { unread: unreadOnly, page });
  const tabs = [
    { label: "All", href: "/notifications", active: !unreadOnly },
    { label: `Unread${unread ? ` (${unread})` : ""}`, href: "/notifications?tab=unread", active: unreadOnly },
  ];
  // Group by Kigali day: Today, Yesterday, Earlier.
  const today = kigaliToday().getTime();
  const day = (d: Date) => { const k = new Date(d.getTime() + 2 * 3600_000); return Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate()); };
  const groups: { label: string; items: typeof items }[] = [];
  for (const n of items) {
    const diff = (today - day(n.createdAt)) / 86_400_000;
    const label = diff <= 0 ? "Today" : diff === 1 ? "Yesterday" : "Earlier";
    const g = groups.find((x) => x.label === label) ?? (groups.push({ label, items: [] }), groups[groups.length - 1]);
    g.items.push(n);
  }
  const markAll = unread > 0 && <ActionButton action={markAllReadAction} label="Mark all as read" variant="secondary" icon={<CheckCheck className="size-4" />} />;
  const prefs = <Link href="/settings/notifications" className="inline-flex items-center gap-2 text-sm text-coral-600"><Settings2 className="size-4" />Choose what you get</Link>;

  const list = total === 0 ? (
    <EmptyState icon={Bell} title={unreadOnly ? "You're all caught up" : "No notifications yet"} body={unreadOnly ? "Nothing unread." : "Alerts about payments to verify, repairs, leases and expenses that need you will show up here."} />
  ) : (
    <div className="space-y-6">
      {groups.map((g) => (
        <section key={g.label}>
          <h2 className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">{g.label}</h2>
          <ul className="space-y-2">
            {g.items.map((n) => {
              const ic = ICON[n.type] ?? { icon: Bell, tone: "lavender" as Tone };
              return (
                <li key={n.id}>
                  {/* A plain link: opening marks it read, so it must not be prefetched. */}
                  <a href={`/notifications/${n.id}`} className={cn("flex items-start gap-4 rounded-3xl px-4 py-3 transition-colors", n.readAt ? "bg-white/50 hover:bg-white/80" : "bg-lavender-100 hover:bg-lavender-200/70")}>
                    <IconTile icon={ic.icon} tone={ic.tone} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-[15px] text-navy-900", !n.readAt && "font-semibold")}>{n.title}</span>
                      {n.body && <span className="block truncate text-sm text-muted">{n.body}</span>}
                      <span className="mt-0.5 block text-xs text-subtle">{timeAgo(n.createdAt)}</span>
                    </span>
                    {!n.readAt && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-coral-500" aria-label="Unread" />}
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {pages > 1 && (
        <nav className="flex items-center justify-center gap-4 text-sm">
          {page > 1 ? <Link href={`/notifications?${new URLSearchParams({ ...(unreadOnly ? { tab: "unread" } : {}), page: String(page - 1) })}`} className="text-coral-600">← Newer</Link> : <span className="text-subtle">← Newer</span>}
          <span className="text-muted">Page {page} of {pages}</span>
          {page < pages ? <Link href={`/notifications?${new URLSearchParams({ ...(unreadOnly ? { tab: "unread" } : {}), page: String(page + 1) })}`} className="text-coral-600">Older →</Link> : <span className="text-subtle">Older →</span>}
        </nav>
      )}
    </div>
  );

  return (
    <Screen title="Notifications" subtitle={unread ? `${unread} unread` : "Your alerts and reminders."} tabs={tabs} actions={markAll} mobileSearch={false}>
      <div className="lg:hidden">
        <div className="mb-4 flex items-center justify-between gap-3">{prefs}{markAll && <div className="w-44">{markAll}</div>}</div>
        {list}
      </div>
      <div className="hidden lg:block">
        <div className="mb-6 flex items-center justify-between"><PillTabs items={tabs} />{prefs}</div>
        <Card className="mx-auto max-w-none">{list}</Card>
      </div>
    </Screen>
  );
}
