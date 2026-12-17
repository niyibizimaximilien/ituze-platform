import Link from "next/link";
import { notFound } from "next/navigation";
import { Info, MessageCircle, Phone, Smartphone } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Composer } from "@/components/messages/composer";
import { ConversationList } from "@/components/messages/list";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { smsLink, whatsappLink } from "@/lib/reminders";
import { NotFoundError } from "@/server/auth/context";
import { requireActor } from "@/server/auth/current";
import { getConversation, listConversations } from "@/server/services/messages";
import { sendMessageAction } from "../actions";

export const metadata = { title: "Conversation" };

const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kigali" });
const dayKey = (d: Date) => new Date(d.getTime() + 2 * 3600_000).toISOString().slice(0, 10);

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor("messages.use");
  const { id } = await params;
  const data = await getConversation(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const list = await listConversations(actor);
  const { conversation: c, messages, tenantInApp } = data;
  const others = c.participants.filter((p) => p.userId !== actor.userId).map((p) => p.user.fullName);
  const title = c.tenant?.fullName ?? (others.join(", ") || "Just you");
  const subtitle = c.tenant ? [c.tenant.code, c.property?.name, c.subject].filter(Boolean).join(" · ") : [c.subject, "Team conversation"].filter(Boolean).join(" · ");
  const lastMine = [...messages].reverse().find((m) => m.senderId === actor.userId);

  const header = (
    <div className="flex items-center gap-3">
      <Avatar name={title} src={c.tenant?.photoUrl ?? null} size={48} round />
      <div className="min-w-0 flex-1">
        <p className="truncate text-lg font-semibold text-navy-900">{c.tenant ? <Link href={`/tenants/${c.tenant.id}`} className="hover:text-coral-600">{title}</Link> : title}</p>
        <p className="truncate text-sm text-muted">{subtitle}</p>
      </div>
      {c.tenant?.phone && <a href={`tel:${c.tenant.phone}`} aria-label={`Call ${title}`} className="inline-flex size-10 items-center justify-center rounded-full bg-coral-100 text-coral-500"><Phone className="size-5" /></a>}
    </div>
  );
  const thread = (
    <ol className="space-y-2" aria-label="Messages">
      {messages.map((m, i) => {
        const mine = m.senderId === actor.userId;
        const newDay = i === 0 || dayKey(messages[i - 1].createdAt) !== dayKey(m.createdAt);
        const showName = !mine && (i === 0 || messages[i - 1].senderId !== m.senderId || newDay);
        return (
          <li key={m.id}>
            {newDay && <p className="my-3 text-center text-xs text-subtle">{formatDate(m.createdAt)}</p>}
            <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[85%] rounded-3xl px-4 py-2.5 lg:max-w-[70%]", mine ? "rounded-br-lg bg-navy-900 text-white" : "rounded-bl-lg bg-white text-navy-900 shadow-card")}>
                {showName && <p className="mb-0.5 text-xs font-semibold text-coral-600">{m.sender.fullName}</p>}
                <p className="text-[15px] break-words whitespace-pre-line">{m.body}</p>
                <p className={cn("mt-1 text-right text-[11px]", mine ? "text-lavender-300" : "text-subtle")}>{time.format(m.createdAt)}</p>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
  const deliver = c.tenant && tenantInApp ? (
    <p className="flex items-center gap-2 rounded-3xl bg-success-50 px-4 py-3 text-sm text-success-700"><Info className="size-4 shrink-0" />{c.tenant.fullName.split(" ")[0]} reads and answers this in their Ituze tenant account.</p>
  ) : c.tenant && lastMine && (
    <div className="rounded-3xl bg-lavender-100/80 p-4 text-sm">
      <p className="flex items-start gap-2 text-muted"><Info className="mt-0.5 size-4 shrink-0 text-lavender-600" />{c.tenant.fullName.split(" ")[0]} doesn&apos;t use the app yet. Send your last message to {formatPhone(c.tenant.phone)}:</p>
      <div className="mt-3 flex gap-2">
        <a href={whatsappLink(c.tenant.phone, lastMine.body)} target="_blank" rel="noopener" className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-success-600 font-medium text-white"><MessageCircle className="size-4" />WhatsApp</a>
        <a href={smsLink(c.tenant.phone, lastMine.body)} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-navy-900 font-medium text-white"><Smartphone className="size-4" />SMS</a>
      </div>
    </div>
  );
  const composer = <Composer action={sendMessageAction.bind(null, c.id)} />;

  return (
    <Screen title={title} mobileTitle={c.tenant ? "Message" : "Team chat"} subtitle={subtitle} back="/messages" mobileSearch={false}>
      <div className="lg:hidden">
        {header}
        <div className="mt-5">{thread}</div>
        {deliver && <div className="mt-4">{deliver}</div>}
        <div className="sticky bottom-28 z-20 mt-4 pb-2">{composer}</div>
      </div>
      <div className="hidden lg:grid lg:grid-cols-[380px_1fr] lg:gap-6">
        <Card className="max-h-[calc(100vh-12rem)] self-start overflow-y-auto"><ConversationList items={list} activeId={c.id} /></Card>
        <Card className="flex max-h-[calc(100vh-12rem)] min-h-[32rem] flex-col">
          <div className="border-b border-lavender-200 pb-4">{header}</div>
          <div className="flex-1 overflow-y-auto py-4 pr-1">{thread}</div>
          {deliver && <div className="mb-3">{deliver}</div>}
          {composer}
        </Card>
      </div>
    </Screen>
  );
}
