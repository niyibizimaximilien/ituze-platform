import { FileText } from "lucide-react";
import { ModulePending } from "@/components/layout/module-pending";
import { requireActor } from "@/server/auth/current";

export const metadata = { title: "Lease Management" };

export default async function Page() {
  await requireActor("leases.view");
  return <ModulePending title="Lease Management" subtitle="Create, track, and manage all your rental leases in one place." icon={FileText} phase={3} />;
}
