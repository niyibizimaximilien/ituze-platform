import { BarChart3 } from "lucide-react";
import { ModulePending } from "@/components/layout/module-pending";
import { requireActor } from "@/server/auth/current";

export const metadata = { title: "Financial Reports" };

export default async function Page() {
  await requireActor("reports.view");
  return <ModulePending title="Financial Reports" subtitle="Track income, expenses and property performance." icon={BarChart3} phase={4} />;
}
