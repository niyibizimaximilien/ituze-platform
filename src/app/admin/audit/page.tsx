import { ScrollText } from "lucide-react";
import { AuditList } from "@/components/admin/audit-list";
import { Pager } from "@/components/admin/bits";
import { Screen } from "@/components/layout/screen";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { PillTabs } from "@/components/ui/tabs";
import { requirePlatformAdmin } from "@/server/auth/current";
import { listPlatformAudit, type PlatformAction } from "@/server/services/platform";

export const metadata = { title: "Audit log" };

const FILTERS: { key: string; label: string; actions?: PlatformAction[] }[] = [
  { key: "all", label: "All" },
  { key: "org-suspend", label: "Org suspended", actions: ["platform.org.suspend"] },
  { key: "org-reactivate", label: "Org reactivated", actions: ["platform.org.reactivate"] },
  { key: "user-suspend", label: "Person suspended", actions: ["platform.user.suspend"] },
  { key: "user-reactivate", label: "Person reactivated", actions: ["platform.user.reactivate"] },
  { key: "admins", label: "Admin rights", actions: ["platform.admin.grant", "platform.admin.revoke"] },
];

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<{ type?: string; page?: string }> }) {
  const admin = await requirePlatformAdmin();
  const sp = await searchParams;
  const f = FILTERS.find((x) => x.key === sp.type) ?? FILTERS[0];
  const r = await listPlatformAudit(admin, { page: Number(sp.page) || 1, actions: f.actions });
  const tabs = FILTERS.map((x) => ({ label: x.label, href: x.key === "all" ? "/admin/audit" : `/admin/audit?type=${x.key}`, active: x.key === f.key }));
  const params = { type: f.key !== "all" ? f.key : undefined };

  return (
    <Screen title="Audit log" subtitle="Every action taken from this console: who, what, to whom, why and when. Entries can't be edited or deleted." home="/admin" mobileSearch={false}>
      <div className="mb-4 -mx-1 overflow-x-auto px-1 scrollbar-none lg:mb-5"><PillTabs items={tabs} /></div>
      <Card className="bg-white/85">
        <p className="mb-1 text-sm text-muted">{r.total} entr{r.total === 1 ? "y" : "ies"}</p>
        {r.entries.length === 0 ? <EmptyState icon={ScrollText} title="Nothing recorded yet" body="Suspensions, reactivations and admin changes will appear here." /> : <AuditList entries={r.entries} showIp />}
        <Pager page={r.page} pages={r.pages} base="/admin/audit" params={params} />
      </Card>
    </Screen>
  );
}
