import { Bell, CheckCheck, CreditCard, MessageSquare, Wrench, type LucideIcon } from "lucide-react";
import { PortalScreen, Panel } from "@/components/portal/bits";
import { ActionButton } from "@/components/forms/action-forms";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import { EmptyState } from "@/components/ui/misc";
import { cn } from "@/lib/cn";
import { timeAgo } from "@/lib/format";
import { requireTenant } from "@/server/auth/current";
import { listNotifications } from "@/server/services/notifications";
import { markAllReadAction } from "../actions";

export const metadata = { title: "Notifications" };

const ICON: Record<string, { icon: LucideIcon; tone: Tone }> = {
  payment_update: { icon: CreditCard, tone: "green" }, repair_update: { icon: Wrench, tone: "violet" }, message_new: { icon: MessageSquare, tone: "blue" },
};

export default async function PortalNotificationsPage({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string }> }) {
  const ctx = await requireTenant();
  const sp = await searchParams;
  const unreadOnly = sp.tab === "unread";
  const { items, unread, total } = await listNotifications(ctx, { unread: unreadOnly, page: Math.max(1, Number(sp.page) || 1) });
  const tabs = [
    { label: "All", href: "/portal/notifications", active: !unreadOnly },
    { label: `Unread${unread ? ` (${unread})` : ""}`, href: "/portal/notifications?tab=unread", active: unreadOnly },
  ];
  return (
    <PortalScreen title="Notifications" subtitle="Updates on your payments, repairs and messages." tabs={tabs} back="/portal" actions={unread > 0 && <ActionButton action={markAllReadAction} label="Mark all as read" variant="secondary" icon={<CheckCheck className="size-4" />} />}>
      {unread > 0 && <div className="mb-4 lg:hidden"><ActionButton action={markAllReadAction} label="Mark all as read" variant="secondary" icon={<CheckCheck className="size-4" />} /></div>}
      {total === 0 ? (
        <EmptyState icon={Bell} title={unreadOnly ? "You're all caught up" : "No notifications yet"} body="You'll be told here when a payment is confirmed, a repair moves forward or your manager writes to you." />
      ) : (
        <Panel>
          <ul className="space-y-2">
            {items.map((n) => {
              const ic = ICON[n.type] ?? { icon: Bell, tone: "lavender" as Tone };
              return (
                <li key={n.id}>
                  {/* A plain link: opening marks it read, so it must not be prefetched. */}
                  <a href={`/notifications/${n.id}`} className={cn("flex items-start gap-3 rounded-2xl px-3 py-3 transition-colors", n.readAt ? "hover:bg-lavender-100/70" : "bg-lavender-100 hover:bg-lavender-200/70")}>
                    <IconTile icon={ic.icon} tone={ic.tone} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-[15px] text-navy-900", !n.readAt && "font-semibold")}>{n.title}</span>
                      {n.body && <span className="block truncate text-sm text-muted">{n.body}</span>}
                      <span className="block text-xs text-subtle">{timeAgo(n.createdAt)}</span>
                    </span>
                    {!n.readAt && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-coral-500" aria-label="Unread" />}
                  </a>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </PortalScreen>
  );
}
