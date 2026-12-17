import { NavProgress } from "@/components/layout/nav-progress";
import { PortalBottomNav, PortalSidebar } from "@/components/portal/nav";
import { PortalTopbar } from "@/components/portal/topbar";
import { requireTenant } from "@/server/auth/current";
import { db } from "@/server/db/client";
import { portalUnreadMessages } from "@/server/services/portal";

export const metadata = { title: { default: "My Home", template: "%s · Ituze" } };

/** Tenant portal frame: its own navigation, separate from the staff app. */
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const t = await requireTenant();
  const [tenant, unreadMessages, unreadNotes] = await Promise.all([
    db.tenant.findUniqueOrThrow({
      where: { id: t.tenantId },
      select: {
        fullName: true, photoUrl: true, organization: { select: { name: true } },
        leases: { where: { status: { in: ["ACTIVE", "PENDING_APPROVAL"] } }, orderBy: { startDate: "desc" }, take: 1, select: { unit: { select: { name: true } }, property: { select: { name: true } } } },
      },
    }),
    portalUnreadMessages(t),
    db.notification.count({ where: { userId: t.userId, organizationId: t.organizationId, readAt: null } }),
  ]);
  const lease = tenant.leases[0];
  return (
    <div className="min-h-dvh bg-surface lg:flex lg:bg-backdrop">
      <NavProgress />
      <PortalSidebar orgName={tenant.organization.name} unreadMessages={unreadMessages} />
      <div className="min-w-0 flex-1">
        <PortalTopbar name={tenant.fullName} photo={tenant.photoUrl} place={lease ? `${lease.unit.name} · ${lease.property.name}` : null} unreadNotes={unreadNotes} />
        {children}
      </div>
      <PortalBottomNav unreadMessages={unreadMessages} />
    </div>
  );
}
