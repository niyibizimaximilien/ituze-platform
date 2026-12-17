import { Screen } from "@/components/layout/screen";
import { InviteForm } from "@/components/forms/team-forms";
import { db } from "@/server/db/client";
import { requireActor } from "@/server/auth/current";
import { listRoles } from "@/server/services/team";
import { inviteAction } from "../actions";

export const metadata = { title: "Invite Team Member" };

export default async function InvitePage() {
  const actor = await requireActor("team.manage");
  const [roles, properties] = await Promise.all([
    listRoles(actor),
    db.property.findMany({ where: { organizationId: actor.organizationId, status: { not: "ARCHIVED" } }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const allowed = roles.filter((r) => r.key !== "owner" || actor.roleKey === "owner");
  return (
    <Screen title="Invite Team Member" mobileTitle="Add Member" subtitle="They get a link to set their password and join." back="/team" mobileSearch={false}>
      <InviteForm action={inviteAction} roles={allowed} properties={properties} />
    </Screen>
  );
}
