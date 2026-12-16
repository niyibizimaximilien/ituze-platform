import { CreditCard } from "lucide-react";
import { ModulePending } from "@/components/layout/module-pending";
import { requireActor } from "@/server/auth/current";

export const metadata = { title: "Payments & Rent Collection" };

export default async function Page() {
  await requireActor("payments.view");
  return <ModulePending title="Payments & Rent Collection" subtitle="Track, collect and manage all rent payments." icon={CreditCard} phase={3} />;
}
