import { Settings } from "lucide-react";
import { ModulePending } from "@/components/layout/module-pending";
import { requireActor } from "@/server/auth/current";

export const metadata = { title: "Settings" };

export default async function Page() {
  await requireActor();
  return <ModulePending title="Settings" subtitle="Manage your account, team, and system preferences." icon={Settings} phase={5} />;
}
