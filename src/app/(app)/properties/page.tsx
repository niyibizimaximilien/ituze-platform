import { Building2 } from "lucide-react";
import { ModulePending } from "@/components/layout/module-pending";
import { requireActor } from "@/server/auth/current";

export const metadata = { title: "Properties" };

export default async function Page() {
  await requireActor("properties.view");
  return <ModulePending title="Properties" subtitle="Manage your buildings and rental properties." icon={Building2} phase={2} />;
}
