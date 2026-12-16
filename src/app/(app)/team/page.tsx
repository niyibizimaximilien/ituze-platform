import { UserCog } from "lucide-react";
import { ModulePending } from "@/components/layout/module-pending";
import { requireActor } from "@/server/auth/current";

export const metadata = { title: "Team & Roles" };

export default async function Page() {
  await requireActor("team.view");
  return <ModulePending title="Team & Roles" subtitle="Invite staff and manage what they can do." icon={UserCog} phase={5} />;
}
