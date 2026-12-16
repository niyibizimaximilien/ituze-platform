import { LayoutGrid } from "lucide-react";
import { ModulePending } from "@/components/layout/module-pending";
import { requireActor } from "@/server/auth/current";

export const metadata = { title: "Rental Units" };

export default async function Page() {
  await requireActor("units.view");
  return <ModulePending title="Rental Units" subtitle="Manage and set up your rental units." icon={LayoutGrid} phase={2} />;
}
