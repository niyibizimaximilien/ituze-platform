import { Plus, Wrench } from "lucide-react";
import { PortalScreen, Panel, RepairRow } from "@/components/portal/bits";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Fab } from "@/components/ui/misc";
import { requireTenant } from "@/server/auth/current";
import { portalRepairs } from "@/server/services/portal";

export const metadata = { title: "Repairs" };

export default async function RepairsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const ctx = await requireTenant();
  const sp = await searchParams;
  const tab = sp.tab === "open" || sp.tab === "done" ? sp.tab : undefined;
  const { rows, counts } = await portalRepairs(ctx, tab);
  const tabs = [
    { label: "All", href: "/portal/repairs", active: !tab, count: counts.all },
    { label: "Open", href: "/portal/repairs?tab=open", active: tab === "open", count: counts.open },
    { label: "Done", href: "/portal/repairs?tab=done", active: tab === "done", count: counts.done },
  ];
  return (
    <PortalScreen title="Repairs" subtitle="Report a problem at home and follow it until it's fixed." tabs={tabs} actions={<ButtonLink href="/portal/repairs/new" icon={<Plus className="size-5" />}>Report a Repair</ButtonLink>}>
      <Panel>
        {rows.length ? (
          <ul className="space-y-1 lg:grid lg:grid-cols-2 lg:gap-x-6 lg:space-y-0">{rows.map((r) => <RepairRow key={r.id} r={r} />)}</ul>
        ) : (
          <EmptyState icon={Wrench} title={counts.all ? "Nothing here" : "No repairs reported"} body={counts.all ? "No repairs in this list." : "If something breaks or stops working, report it here with a photo. You'll see each step until it's fixed."} action={!counts.all && <ButtonLink href="/portal/repairs/new" icon={<Plus className="size-5" />}>Report a Repair</ButtonLink>} />
        )}
      </Panel>
      <Fab href="/portal/repairs/new" label="Report a repair" />
    </PortalScreen>
  );
}
