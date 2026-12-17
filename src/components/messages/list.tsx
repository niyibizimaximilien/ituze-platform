import Link from "next/link";
import { MessageSquare, Users } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/misc";
import { cn } from "@/lib/cn";
import { timeAgo } from "@/lib/format";
import type { listConversations } from "@/server/services/messages";

type Item = Awaited<ReturnType<typeof listConversations>>[number];

export function ConversationList({ items, activeId, filtered }: { items: Item[]; activeId?: string; filtered?: boolean }) {
  if (!items.length) return <EmptyState icon={MessageSquare} title={filtered ? "No conversations here" : "No messages yet"} body={filtered ? "Try another filter." : "Start a conversation with a tenant or your team."} />;
  return (
    <ul className="space-y-3 lg:space-y-1.5">
      {items.map((c) => (
        <li key={c.id}>
          <Link href={`/messages/${c.id}`} className={cn("flex items-center gap-3 rounded-3xl px-3 py-3 transition-colors", c.id === activeId ? "bg-navy-900 text-white" : c.unread ? "bg-lavender-100 hover:bg-lavender-200/70" : "bg-white/85 shadow-card lg:bg-transparent lg:shadow-none lg:hover:bg-lavender-100/70")}>
            {c.kind === "team" && !c.photo ? (
              <span className={cn("inline-flex size-12 shrink-0 items-center justify-center rounded-full", c.id === activeId ? "bg-white/15" : "bg-lavender-200 text-navy-700")}><Users className="size-5" /></span>
            ) : <Avatar name={c.title} src={c.photo} size={48} round />}
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2">
                <span className={cn("truncate text-[15px]", c.unread ? "font-semibold" : "font-medium", c.id === activeId ? "text-white" : "text-navy-900")}>{c.title}</span>
                {c.last && <span className={cn("ml-auto shrink-0 text-xs", c.id === activeId ? "text-lavender-300" : "text-subtle")}>{timeAgo(c.last.at)}</span>}
              </span>
              <span className={cn("block truncate text-sm", c.id === activeId ? "text-lavender-200" : "text-muted")}>
                {c.subject ? `${c.subject} · ` : ""}{c.last ? `${c.last.mine ? "You: " : c.kind === "team" ? `${c.last.by.split(" ")[0]}: ` : ""}${c.last.body}` : "No messages"}
              </span>
            </span>
            {c.unread && c.id !== activeId && <span className="size-2.5 shrink-0 rounded-full bg-coral-500" aria-label="Unread" />}
          </Link>
        </li>
      ))}
    </ul>
  );
}
