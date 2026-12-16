import { Users } from "lucide-react";
import { ModulePending } from "@/components/layout/module-pending";
import { requireActor } from "@/server/auth/current";

export const metadata = { title: "Tenants" };

export default async function Page() {
  await requireActor("tenants.view");
  return <ModulePending title="Tenants" subtitle="Tenant management." icon={Users} phase={2} />;
}
