import { Receipt } from "lucide-react";
import { ModulePending } from "@/components/layout/module-pending";
import { requireActor } from "@/server/auth/current";

export const metadata = { title: "Expenses Management" };

export default async function Page() {
  await requireActor("expenses.view");
  return <ModulePending title="Expenses Management" subtitle="Track and control all property-related expenses." icon={Receipt} phase={4} />;
}
