import { AlertTriangle } from "lucide-react";
import { ModulePending } from "@/components/layout/module-pending";
import { requireActor } from "@/server/auth/current";

export const metadata = { title: "Outstanding Rent" };

export default async function Page() {
  await requireActor("arrears.view");
  return <ModulePending title="Outstanding Rent" subtitle="Tenants with overdue balances." icon={AlertTriangle} phase={3} />;
}
