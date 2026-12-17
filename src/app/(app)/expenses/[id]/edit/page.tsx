import { notFound, redirect } from "next/navigation";
import { Screen } from "@/components/layout/screen";
import { ExpenseForm } from "@/components/forms/expense-form";
import { kigaliToday } from "@/lib/dates";
import { NotFoundError } from "@/server/auth/context";
import { requireActor } from "@/server/auth/current";
import { expenseFormOptions, getExpense } from "@/server/services/expenses";
import { updateExpenseAction } from "../../actions";

export const metadata = { title: "Edit Expense" };

export default async function EditExpensePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor("expenses.record");
  const { id } = await params;
  const data = await getExpense(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const e = data.expense;
  if (e.status !== "PENDING" || !(actor.permissions.has("expenses.approve") || e.recordedById === actor.userId)) redirect(`/expenses/${id}`);
  const options = await expenseFormOptions(actor);
  const initial: Record<string, string> = {
    title: e.title, categoryId: e.categoryId, amount: String(e.amount), paidAt: e.paidAt.toISOString().slice(0, 10),
    propertyId: e.propertyId ?? "", unitId: e.unitId ?? "", maintenanceRequestId: e.maintenanceRequestId ?? "",
    method: e.method ?? "", vendor: e.vendor ?? "", description: e.description ?? "",
  };
  return (
    <Screen title="Edit Expense" subtitle={`${e.code} · waiting for approval`} back={`/expenses/${id}`} mobileSearch={false}>
      <ExpenseForm action={updateExpenseAction.bind(null, id)} options={options} initial={initial} today={kigaliToday().toISOString().slice(0, 10)} submitLabel="Save Changes" canApprove={false} scoped={!!actor.propertyIds} />
    </Screen>
  );
}
