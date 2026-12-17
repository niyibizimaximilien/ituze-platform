import { MessageSquare, Phone } from "lucide-react";
import { PortalScreen } from "@/components/portal/bits";
import { Composer } from "@/components/messages/composer";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { requireTenant } from "@/server/auth/current";
import { portalConversation } from "@/server/services/portal";
import { sendMessageAction } from "../actions";

export const metadata = { title: "Messages" };

const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kigali" });
const dayKey = (d: Date) => new Date(d.getTime() + 2 * 3600_000).toISOString().slice(0, 10);

/** One conversation: the tenant and their property management team. */
export default async function PortalMessagesPage() {
  const ctx = await requireTenant();
  const { messages, org } = await portalConversation(ctx);

  const header = (
    <div className="flex items-center gap-3">
      <Avatar name={org.name} src={org.logoUrl} size={48} round />
      <div className="min-w-0 flex-1">
        <p className="truncate text-lg font-semibold text-navy-900">{org.name}</p>
        <p className="truncate text-sm text-muted">Your property management team</p>
      </div>
      {org.phone && <a href={`tel:${org.phone}`} aria-label={`Call ${org.name}`} className="inline-flex size-10 items-center justify-center rounded-full bg-coral-100 text-coral-500"><Phone className="size-5" /></a>}
    </div>
  );

  const thread = messages.length ? (
    <ol className="space-y-2" aria-label="Messages">
      {messages.map((m, i) => {
        const newDay = i === 0 || dayKey(messages[i - 1].createdAt) !== dayKey(m.createdAt);
        const showName = !m.mine && (newDay || messages[i - 1].senderId !== m.senderId);
        return (
          <li key={m.id}>
            {newDay && <p className="my-3 text-center text-xs text-subtle">{formatDate(m.createdAt)}</p>}
            <div className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[85%] rounded-3xl px-4 py-2.5 lg:max-w-[70%]", m.mine ? "rounded-br-lg bg-navy-900 text-white" : "rounded-bl-lg bg-white text-navy-900 shadow-card")}>
                {showName && <p className="mb-0.5 text-xs font-semibold text-coral-600">{m.sender.fullName}</p>}
                <p className="text-[15px] break-words whitespace-pre-line">{m.body}</p>
                <p className={cn("mt-1 text-right text-[11px]", m.mine ? "text-lavender-300" : "text-subtle")}>{time.format(m.createdAt)}</p>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  ) : (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-lavender-200 text-navy-700"><MessageSquare className="size-7" /></span>
      <p className="mt-3 font-semibold text-navy-900">Say hello to {org.name}</p>
      <p className="mt-1 max-w-sm text-sm text-muted">Ask about your rent, your lease or anything at home. Your manager answers here and you get a notification.</p>
    </div>
  );
  const composer = <Composer action={sendMessageAction} />;

  return (
    <PortalScreen title="Messages" subtitle={`Talk to ${org.name}`}>
      <div className="lg:hidden">
        <div className="rounded-3xl bg-white/85 p-3 shadow-card">{header}</div>
        <div className="mt-5">{thread}</div>
        <div className="sticky bottom-28 z-20 mt-4 pb-2">{composer}</div>
      </div>
      <section className="hidden min-h-[34rem] flex-col rounded-3xl bg-white/85 p-6 shadow-card lg:flex lg:max-h-[calc(100vh-13rem)]">
        <div className="border-b border-lavender-200 pb-4">{header}</div>
        <div className="flex-1 overflow-y-auto py-4 pr-1">{thread}</div>
        {composer}
      </section>
    </PortalScreen>
  );
}
