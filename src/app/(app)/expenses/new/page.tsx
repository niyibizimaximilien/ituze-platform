import { Screen } from "@/components/layout/screen";
import { ExpenseForm } from "@/components/forms/expense-form";
import { kigaliToday } from "@/lib/dates";
import { requireActor } from "@/server/auth/current";
import { expenseFormOptions } from "@/server/services/expenses";
import { createExpenseAction } from "../actions";

export const metadata = { title: "Add Expense" };

export default async function NewExpensePage({ searchParams }: { searchParams: Promise<{ repair?: string; property?: string }> }) {
  const actor = await requireActor("expenses.record");
  const [sp, options] = await Promise.all([searchParams, expenseFormOptions(actor)]);
  const repair = options.repairs.find((r) => r.id === sp.repair);
  const maint = options.categories.find((c) => c.key === "maintenance");
  const initial: Record<string, string> = repair
    ? { maintenanceRequestId: repair.id, propertyId: repair.propertyId, ...(repair.unitId ? { unitId: repair.unitId } : {}), title: repair.title, ...(maint ? { categoryId: maint.id } : {}) }
    : options.properties.some((p) => p.id === sp.property) ? { propertyId: sp.property! } : {};
  return (
    <Screen title="Add Expense" subtitle="Record a bill, repair or other cost." back={repair ? `/maintenance/${repair.id}` : "/expenses"} mobileSearch={false}>
      <ExpenseForm action={createExpenseAction} options={options} initial={initial} today={kigaliToday().toISOString().slice(0, 10)} submitLabel="Save Expense" canApprove={actor.permissions.has("expenses.approve")} scoped={!!actor.propertyIds} />
    </Screen>
  );
}
