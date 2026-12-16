import { BottomNav } from "@/components/layout/bottom-nav";
import { visibleNav } from "@/components/layout/nav";
import { NavProgress } from "@/components/layout/nav-progress";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { getViewer, requireActor } from "@/server/auth/current";
import { getUnreadCounts } from "@/server/services/shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor(); // one database round trip (session + permissions)
  const viewer = (await getViewer())!;
  // Not awaited: badges stream in, so the frame and page never wait on them.
  const unread = getUnreadCounts(actor);
  const allowed = visibleNav(actor.permissions).map((n) => n.key);

  return (
    <div className="min-h-dvh bg-surface lg:flex lg:bg-backdrop">
      <NavProgress />
      <Sidebar allowed={allowed} unread={unread} canAddProperty={actor.permissions.has("properties.manage")} />
      <div className="min-w-0 flex-1">
        <Topbar viewer={viewer} unread={unread} />
        {children}
      </div>
      <BottomNav allowed={allowed} />
    </div>
  );
}
