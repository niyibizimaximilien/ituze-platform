import { NextResponse, type NextRequest } from "next/server";
import { getActor } from "@/server/auth/current";
import { can } from "@/server/auth/context";
import { exportPayments, METHOD_LABELS } from "@/server/services/payments";
import { historyFilter } from "@/server/services/payment-filters";

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // Quote, and defuse spreadsheet formulas (=, +, -, @) in user-entered text.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

/** CSV of the payments matching the history filters. */
export async function GET(req: NextRequest) {
  const actor = await getActor();
  if (!actor || !can(actor, "payments.view") || !can(actor, "reports.export")) return new NextResponse("Not allowed", { status: 403 });
  const sp = Object.fromEntries(req.nextUrl.searchParams.entries());
  const rows = await exportPayments(actor, historyFilter(sp));
  const head = ["Reference", "Receipt", "Paid on", "Tenant", "Property", "Unit", "Lease", "Amount (RWF)", "Method", "Transaction ID", "Status", "Notes"];
  const lines = rows.map((p) => [
    p.reference, p.receipt?.number, p.paidAt.toISOString().slice(0, 10), p.tenant.fullName, p.lease.property.name, p.lease.unit.name, p.lease.code,
    p.amount, METHOD_LABELS[p.method], p.transactionRef, p.status, p.notes,
  ].map(cell).join(","));
  const csv = "\uFEFF" + [head.map(cell).join(","), ...lines].join("\r\n");
  return new NextResponse(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="ituze-payments-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
}
