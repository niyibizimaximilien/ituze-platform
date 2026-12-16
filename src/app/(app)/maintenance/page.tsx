import { Wrench } from "lucide-react";
import { ModulePending } from "@/components/layout/module-pending";
import { requireActor } from "@/server/auth/current";

export const metadata = { title: "Maintenance Requests" };

export default async function Page() {
  await requireActor("maintenance.view", "maintenance.work");
  return <ModulePending title="Maintenance Requests" subtitle="Track, assign and resolve property maintenance issues." icon={Wrench} phase={4} />;
}
