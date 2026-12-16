import { BottomNav } from "@/components/layout/bottom-nav";
import { visibleNav } from "@/components/layout/nav";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { requireActor } from "@/server/auth/current";
import { getShellData } from "@/server/services/shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor();
  const shell = await getShellData(actor);
  const allowed = visibleNav(actor.permissions).map((n) => n.key);

  return (
    <div className="min-h-dvh bg-surface lg:flex lg:bg-backdrop">
      <Sidebar allowed={allowed} unread={shell.unreadMessages} canAddProperty={actor.permissions.has("properties.manage")} />
      <div className="min-w-0 flex-1">
        <Topbar viewer={shell.viewer} unread={shell.unreadNotifications} />
        {children}
      </div>
      <BottomNav allowed={allowed} />
    </div>
  );
}
