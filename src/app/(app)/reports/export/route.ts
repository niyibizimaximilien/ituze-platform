import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/server/db/client";
import { can } from "@/server/auth/context";
import { getActor } from "@/server/auth/current";
import { financialReport, parsePeriod, reportLedgers } from "@/server/services/reports";
import { reportPdf, reportXlsx } from "@/server/report-export";

/** Financial report for a period as Excel (?format=xlsx) or PDF (?format=pdf). */
export async function GET(req: NextRequest) {
  const actor = await getActor();
  if (!actor || !can(actor, "reports.view") || !can(actor, "reports.export")) return new NextResponse("Not allowed", { status: 403 });
  const sp = Object.fromEntries(req.nextUrl.searchParams.entries());
  const format = sp.format === "pdf" ? "pdf" : "xlsx";
  const period = parsePeriod(sp);
  const [report, org, user] = await Promise.all([
    financialReport(actor, period),
    db.organization.findUnique({ where: { id: actor.organizationId }, select: { name: true } }),
    db.user.findUnique({ where: { id: actor.userId }, select: { fullName: true } }),
  ]);
  const meta = { orgName: org?.name ?? "Ituze", periodLabel: period.label, generatedBy: user?.fullName ?? "Ituze", generatedAt: new Date() };
  const name = `ituze-report-${period.fromStr}-to-${period.toStr}`;
  if (format === "pdf") {
    const bytes = await reportPdf(report, meta);
    return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}.pdf"`, "Cache-Control": "no-store" } });
  }
  const buf = await reportXlsx(report, await reportLedgers(actor, period), meta);
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}.xlsx"`, "Cache-Control": "no-store" } });
}
