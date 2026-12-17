import { AdminBottomNav, AdminSidebar } from "@/components/admin/nav";
import { AdminTopbar } from "@/components/admin/topbar";
import { NavProgress } from "@/components/layout/nav-progress";
import { getActor, requirePlatformAdmin } from "@/server/auth/current";
import { db } from "@/server/db/client";

export const metadata = { title: { default: "Platform console", template: "%s · Ituze console" } };

/** The super admin console: its own frame, above every organization. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requirePlatformAdmin();
  const [suspendedOrgs, actor] = await Promise.all([db.organization.count({ where: { status: "SUSPENDED" } }), getActor()]);
  return (
    <div className="min-h-dvh bg-surface lg:flex lg:bg-backdrop">
      <NavProgress />
      <AdminSidebar suspendedOrgs={suspendedOrgs} />
      <div className="min-w-0 flex-1">
        <AdminTopbar name={admin.fullName} email={admin.email} avatarUrl={admin.avatarUrl} homeOrg={!!actor && actor.roleKey !== "tenant"} />
        {children}
      </div>
      <AdminBottomNav />
    </div>
  );
}
