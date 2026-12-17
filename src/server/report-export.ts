import "server-only";
import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { financialReport, reportLedgers } from "./services/reports";
import { METHOD_LABELS } from "./services/payments";

type Report = Awaited<ReturnType<typeof financialReport>>;
type Ledgers = Awaited<ReturnType<typeof reportLedgers>>;
export type ExportMeta = { orgName: string; periodLabel: string; generatedBy: string; generatedAt: Date };

const NAVY = "FF1E1B4B";
const money = '#,##0" RWF"';
const kigali = (d: Date) => new Date(d.getTime() + 2 * 3600_000).toISOString().slice(0, 10);
/** Stop user text from being read as a spreadsheet formula. */
const safe = (v: string | null | undefined) => (v && /^[=+\-@]/.test(v) ? `'${v}` : v ?? "");

function sheet(wb: ExcelJS.Workbook, name: string, columns: { header: string; key: string; width: number; money?: boolean }[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width, style: c.money ? { numFmt: money } : {} }));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
  head.height = 20;
  return ws;
}

/** Excel workbook: Summary, Monthly, Properties, Categories, Payments, Expenses. Every number comes from the ledgers sheets. */
export async function reportXlsx(r: Report, l: Ledgers, meta: ExportMeta): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Ituze Real Estate";
  wb.created = meta.generatedAt;

  const s = wb.addWorksheet("Summary");
  s.columns = [{ width: 34 }, { width: 22 }, { width: 22 }, { width: 14 }];
  s.addRow([`${meta.orgName}: Financial Report`]).font = { bold: true, size: 16, color: { argb: NAVY } };
  s.addRow([`Period: ${meta.periodLabel}`]);
  s.addRow([`Generated ${kigali(meta.generatedAt)} by ${meta.generatedBy}`]).font = { italic: true, color: { argb: "FF6B7280" } };
  s.addRow([]);
  const h = s.addRow(["Measure", "This period", "Previous period", "Change %"]);
  h.font = { bold: true, color: { argb: "FFFFFFFF" } };
  h.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } }; });
  const t = r.totals, p = r.previous, d = r.deltas;
  for (const [label, a, b, ch] of [
    ["Rent due", t.rentDue, p.rentDue, d.rentDue], ["Rent collected", t.collected, p.collected, d.collected], ["Outstanding (rent due in period)", t.outstanding, p.outstanding, d.outstanding],
    ["Approved expenses", t.expenses, p.expenses, d.expenses], ["Net income", t.net, p.net, d.net],
  ] as [string, number, number, number | null][]) {
    const row = s.addRow([label, a, b, ch == null ? "" : ch / 100]);
    row.getCell(2).numFmt = money; row.getCell(3).numFmt = money; row.getCell(4).numFmt = "0.0%";
  }
  s.addRow(["Collection rate", t.collectionRate == null ? "" : t.collectionRate / 100, p.collectionRate == null ? "" : p.collectionRate / 100]).eachCell((c, i) => { if (i > 1) c.numFmt = "0%"; });
  s.addRow(["Payments received", t.payments, p.payments]);
  s.addRow(["Occupancy (today)", `${r.occupancy.occupied} of ${r.occupancy.units} units (${r.occupancy.rate}%)`]);
  s.addRow([]);
  s.addRow(["Income = completed payments received in the period. Expenses = approved expenses paid in the period."]).font = { italic: true, color: { argb: "FF6B7280" } };

  const m = sheet(wb, "Monthly", [{ header: "Month", key: "month", width: 14 }, { header: "Income", key: "revenue", width: 18, money: true }, { header: "Expenses", key: "expenses", width: 18, money: true }, { header: "Net", key: "net", width: 18, money: true }]);
  for (const x of r.months) m.addRow({ month: x.key, revenue: x.revenue, expenses: x.expenses, net: x.revenue - x.expenses });

  const pr = sheet(wb, "Properties", [
    { header: "Property", key: "name", width: 28 }, { header: "Location", key: "place", width: 24 }, { header: "Type", key: "type", width: 16 }, { header: "Units", key: "units", width: 8 },
    { header: "Occupied", key: "occupied", width: 10 }, { header: "Occupancy %", key: "occ", width: 12 }, { header: "Income", key: "income", width: 18, money: true },
    { header: "Expenses", key: "expenses", width: 18, money: true }, { header: "Net", key: "net", width: 18, money: true },
  ]);
  for (const x of r.properties) pr.addRow({ name: safe(x.name), place: safe(x.place), type: x.type, units: x.units, occupied: x.occupied, occ: x.occupancy, income: x.income, expenses: x.expenses, net: x.net });
  if (r.orgWideExpenses) pr.addRow({ name: "Company-wide (no property)", expenses: r.orgWideExpenses, net: -r.orgWideExpenses });

  const c = sheet(wb, "Categories", [{ header: "Category", key: "name", width: 24 }, { header: "Amount", key: "amount", width: 18, money: true }, { header: "Share %", key: "share", width: 10 }]);
  for (const x of r.categories) c.addRow({ name: x.name, amount: x.amount, share: x.share });

  const pay = sheet(wb, "Payments", [
    { header: "Reference", key: "ref", width: 14 }, { header: "Receipt", key: "rcpt", width: 14 }, { header: "Paid on", key: "date", width: 12 }, { header: "Tenant", key: "tenant", width: 24 },
    { header: "Property", key: "property", width: 22 }, { header: "Unit", key: "unit", width: 10 }, { header: "Lease", key: "lease", width: 12 }, { header: "Method", key: "method", width: 18 },
    { header: "Transaction ID", key: "txn", width: 18 }, { header: "Amount", key: "amount", width: 16, money: true },
  ]);
  for (const x of l.payments) pay.addRow({ ref: x.reference, rcpt: x.receipt?.number ?? "", date: kigali(x.paidAt), tenant: safe(x.tenant.fullName), property: safe(x.lease.property.name), unit: safe(x.lease.unit.name), lease: x.lease.code, method: METHOD_LABELS[x.method], txn: safe(x.transactionRef), amount: x.amount });

  const ex = sheet(wb, "Expenses", [
    { header: "Code", key: "code", width: 12 }, { header: "Paid on", key: "date", width: 12 }, { header: "Description", key: "title", width: 32 }, { header: "Category", key: "cat", width: 18 },
    { header: "Property", key: "property", width: 22 }, { header: "Unit", key: "unit", width: 10 }, { header: "Vendor", key: "vendor", width: 20 }, { header: "Amount", key: "amount", width: 16, money: true },
  ]);
  for (const x of l.expenses) ex.addRow({ code: x.code, date: x.paidAt.toISOString().slice(0, 10), title: safe(x.title), cat: x.category.name, property: safe(x.property?.name ?? "Company-wide"), unit: safe(x.unit?.name), vendor: safe(x.vendor), amount: x.amount });

  return Buffer.from(await wb.xlsx.writeBuffer());
}

/* ───────── PDF ───────── */

const A4: [number, number] = [595.28, 841.89];
const M = 44;
const C = { navy: rgb(0.118, 0.106, 0.294), coral: rgb(0.992, 0.42, 0.44), muted: rgb(0.42, 0.45, 0.5), line: rgb(0.86, 0.85, 0.96), band: rgb(0.95, 0.94, 0.99), green: rgb(0.1, 0.55, 0.3), red: rgb(0.8, 0.15, 0.15) };
/** Standard PDF fonts only cover Latin-1: swap anything else so drawing never throws. */
const latin = (s: string) => s.replace(/[\u2013\u2014]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
const rwf = (n: number) => `RWF ${new Intl.NumberFormat("en-US").format(Math.round(n))}`;

class Writer {
  page!: PDFPage;
  y = 0;
  constructor(private doc: PDFDocument, private font: PDFFont, private bold: PDFFont, private footer: string) { this.newPage(); }
  newPage() {
    this.page = this.doc.addPage(A4);
    this.y = A4[1] - M;
    const n = this.doc.getPageCount();
    this.page.drawText(latin(`${this.footer} | Page ${n}`), { x: M, y: 24, size: 8, font: this.font, color: C.muted });
  }
  need(h: number) { if (this.y - h < M) this.newPage(); }
  text(s: string, o: { x?: number; size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; right?: number } = {}) {
    const f = o.bold ? this.bold : this.font, size = o.size ?? 10, t = latin(s);
    const x = o.right != null ? o.right - f.widthOfTextAtSize(t, size) : o.x ?? M;
    this.page.drawText(t, { x, y: this.y, size, font: f, color: o.color ?? C.navy });
  }
  fit(s: string, width: number, size: number, bold = false) {
    const f = bold ? this.bold : this.font;
    const t = latin(s);
    if (f.widthOfTextAtSize(t, size) <= width) return t;
    let cut = t;
    while (cut.length > 1 && f.widthOfTextAtSize(`${cut}...`, size) > width) cut = cut.slice(0, -1);
    return `${cut}...`;
  }
  heading(s: string) { this.need(40); this.y -= 22; this.text(s, { size: 13, bold: true }); this.y -= 8; }
  /** Simple table; numeric columns right-aligned. */
  table(cols: { label: string; w: number; num?: boolean }[], rows: string[][]) {
    const width = A4[0] - 2 * M;
    const total = cols.reduce((a, c) => a + c.w, 0);
    const ws = cols.map((c) => (c.w / total) * width);
    const head = () => {
      this.need(22);
      this.page.drawRectangle({ x: M, y: this.y - 6, width, height: 18, color: C.navy });
      let x = M;
      cols.forEach((c, i) => { const t = this.fit(c.label, ws[i] - 8, 8.5, true); this.text(t, { size: 8.5, bold: true, color: rgb(1, 1, 1), ...(c.num ? { right: x + ws[i] - 4 } : { x: x + 4 }) }); x += ws[i]; });
      this.y -= 18;
    };
    head();
    rows.forEach((r, ri) => {
      if (this.y - 16 < M) { this.newPage(); head(); }
      if (ri % 2) this.page.drawRectangle({ x: M, y: this.y - 5, width, height: 16, color: C.band });
      let x = M;
      r.forEach((v, i) => { const t = this.fit(v, ws[i] - 8, 8.5); this.text(t, { size: 8.5, ...(cols[i].num ? { right: x + ws[i] - 4 } : { x: x + 4 }) }); x += ws[i]; });
      this.y -= 16;
    });
    if (rows.length === 0) { this.text("Nothing recorded in this period.", { size: 9, color: C.muted, x: M + 4 }); this.y -= 16; }
  }
}

/** PDF summary: headline figures, monthly table, property performance, expense categories. */
export async function reportPdf(r: Report, meta: ExportMeta): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(latin(`${meta.orgName} Financial Report ${meta.periodLabel}`));
  doc.setProducer("Ituze Real Estate");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const w = new Writer(doc, font, bold, `${meta.orgName} - Financial Report - ${meta.periodLabel}`);

  w.page.drawRectangle({ x: 0, y: A4[1] - 110, width: A4[0], height: 110, color: C.navy });
  w.y = A4[1] - 48;
  w.text("Ituze", { size: 11, bold: true, color: C.coral });
  w.y -= 26; w.text(`${meta.orgName}: Financial Report`, { size: 20, bold: true, color: rgb(1, 1, 1) });
  w.y -= 18; w.text(`${meta.periodLabel}  |  Generated ${kigali(meta.generatedAt)} by ${meta.generatedBy}`, { size: 9, color: rgb(0.85, 0.84, 0.98) });
  w.y = A4[1] - 140;

  const t = r.totals, d = r.deltas;
  const kpis: [string, number, number | null, boolean][] = [["Rent due", t.rentDue, d.rentDue, false], ["Collected", t.collected, d.collected, false], ["Outstanding", t.outstanding, d.outstanding, true], ["Expenses", t.expenses, d.expenses, true], ["Net income", t.net, d.net, false]];
  const boxW = (A4[0] - 2 * M - 4 * 8) / 5;
  kpis.forEach(([label, v, ch, inv], i) => {
    const x = M + i * (boxW + 8);
    w.page.drawRectangle({ x, y: w.y - 50, width: boxW, height: 62, color: C.band, borderColor: C.line, borderWidth: 0.5 });
    const y0 = w.y;
    w.text(label, { x: x + 8, size: 8, color: C.muted });
    w.y -= 18; w.text(w.fit(rwf(v), boxW - 14, 10.5, true), { x: x + 8, size: 10.5, bold: true });
    if (ch != null) { w.y -= 16; const good = inv ? ch <= 0 : ch >= 0; w.text(`${ch >= 0 ? "+" : ""}${ch}% vs prev.`, { x: x + 8, size: 7.5, color: good ? C.green : C.red }); }
    w.y = y0;
  });
  w.y -= 72;
  w.text(`Collection rate: ${t.collectionRate == null ? "-" : `${t.collectionRate}%`}   |   Payments received: ${t.payments}   |   Occupancy today: ${r.occupancy.occupied}/${r.occupancy.units} units (${r.occupancy.rate}%)`, { size: 9, color: C.muted });

  w.heading("Monthly income and expenses");
  w.table([{ label: "Month", w: 2 }, { label: "Income", w: 3, num: true }, { label: "Expenses", w: 3, num: true }, { label: "Net", w: 3, num: true }],
    r.months.map((m) => [m.key, rwf(m.revenue), rwf(m.expenses), rwf(m.revenue - m.expenses)]));

  w.heading("Property performance");
  const prows = r.properties.map((p) => [p.name, String(p.units), `${p.occupancy}%`, rwf(p.income), rwf(p.expenses), rwf(p.net)]);
  if (r.orgWideExpenses) prows.push(["Company-wide (no property)", "", "", "", rwf(r.orgWideExpenses), rwf(-r.orgWideExpenses)]);
  w.table([{ label: "Property", w: 4 }, { label: "Units", w: 1.2, num: true }, { label: "Occupancy", w: 1.6, num: true }, { label: "Income", w: 3, num: true }, { label: "Expenses", w: 3, num: true }, { label: "Net", w: 3, num: true }], prows);

  w.heading("Expenses by category");
  w.table([{ label: "Category", w: 4 }, { label: "Share", w: 1.5, num: true }, { label: "Amount", w: 3, num: true }], r.categories.map((c) => [c.name, `${c.share}%`, rwf(c.amount)]));

  w.need(30); w.y -= 22;
  w.text("Income = completed payments received in the period. Expenses = approved expenses paid in the period.", { size: 8, color: C.muted });
  w.y -= 11; w.text("Full payment and expense ledgers are in the Excel export.", { size: 8, color: C.muted });
  return doc.save();
}
