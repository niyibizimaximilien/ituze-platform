import { MessageSquare, Plus } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Fab, SearchBox } from "@/components/ui/misc";
import { PillTabs } from "@/components/ui/tabs";
import { ConversationList } from "@/components/messages/list";
import { requireActor } from "@/server/auth/current";
import { listConversations } from "@/server/services/messages";

export const metadata = { title: "Messages" };

type Filter = "tenants" | "team" | "unread";

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ filter?: string; q?: string }> }) {
  const actor = await requireActor("messages.use");
  const sp = await searchParams;
  const filter = (["tenants", "team", "unread"] as Filter[]).includes(sp.filter as Filter) ? (sp.filter as Filter) : undefined;
  const items = await listConversations(actor, { filter, q: sp.q });
  const tabs = [
    { label: "All", href: "/messages", active: !filter },
    { label: "Tenants", href: "/messages?filter=tenants", active: filter === "tenants" },
    { label: "Team", href: "/messages?filter=team", active: filter === "team" },
    { label: "Unread", href: "/messages?filter=unread", active: filter === "unread" },
  ];
  const newBtn = <ButtonLink href="/messages/new" icon={<Plus className="size-5" />}>New Message</ButtonLink>;
  return (
    <Screen title="Messages" subtitle="Conversations with tenants and your team." tabs={tabs.slice(0, 3)} actions={newBtn}>
      <div className="lg:hidden">
        <div className="mb-4"><SearchBox q={sp.q} placeholder="Search messages" hidden={{ filter }} /></div>
        <ConversationList items={items} filtered={!!(filter || sp.q)} />
        <Fab href="/messages/new" label="New message" />
      </div>
      <div className="hidden lg:grid lg:grid-cols-[380px_1fr] lg:gap-6">
        <Card className="self-start">
          <div className="mb-3"><PillTabs items={tabs} /></div>
          <div className="mb-3"><SearchBox q={sp.q} placeholder="Search messages" hidden={{ filter }} /></div>
          <ConversationList items={items} filtered={!!(filter || sp.q)} />
        </Card>
        <Card className="flex min-h-[28rem] flex-col items-center justify-center text-center">
          <span className="inline-flex size-16 items-center justify-center rounded-2xl bg-lavender-200 text-navy-700"><MessageSquare className="size-8" /></span>
          <p className="mt-4 text-lg font-semibold text-navy-900">Pick a conversation</p>
          <p className="mt-1 max-w-sm text-sm text-muted">Or start a new one with a tenant or your team.</p>
          <div className="mt-5">{newBtn}</div>
        </Card>
      </div>
    </Screen>
  );
}
