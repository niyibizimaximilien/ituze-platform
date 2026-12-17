"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompact, formatRWF } from "@/lib/format";

const tip = { borderRadius: 16, border: "none", boxShadow: "0 8px 24px -12px rgba(28,33,65,.25)" };
const tick = { fill: "#6b6f8e", fontSize: 12 };

/** Coral area line (Monthly Spending, Rent Collection Trend). */
export function TrendArea({ data, dataKey, label, height = 220 }: { data: Record<string, string | number>[]; dataKey: string; label: string; height?: number }) {
  return (
    <div className="w-full" style={{ height }} role="img" aria-label={label}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 10, right: 8, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id={`g-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fd6a70" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#fd6a70" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#e3e4fb" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={tick} />
          <YAxis tickFormatter={formatCompact} tickLine={false} axisLine={false} tick={tick} width={48} />
          <Tooltip formatter={(v) => [formatRWF(Number(v)), label]} contentStyle={tip} />
          <Area type="monotone" dataKey={dataKey} stroke="#fd5a63" strokeWidth={2.5} fill={`url(#g-${dataKey})`} dot={{ r: 4, fill: "#fff", stroke: "#fd5a63", strokeWidth: 2 }} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Revenue (lavender) vs expenses (coral) per month (Financial Reports). */
export function RevenueExpenseBars({ data, height = 260 }: { data: { label: string; revenue: number; expenses: number }[]; height?: number }) {
  return (
    <div className="w-full" style={{ height }} role="img" aria-label="Revenue and expenses by month">
      <ResponsiveContainer>
        <BarChart data={data} barGap={4} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#e3e4fb" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={tick} />
          <YAxis tickFormatter={formatCompact} tickLine={false} axisLine={false} tick={tick} width={48} />
          <Tooltip cursor={{ fill: "rgba(174,160,253,0.12)" }} formatter={(v, n) => [formatRWF(Number(v)), n === "revenue" ? "Revenue" : "Expenses"]} contentStyle={tip} />
          <Bar dataKey="revenue" fill="#9d8cfc" radius={[6, 6, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          <Bar dataKey="expenses" fill="#fd7a80" radius={[6, 6, 0, 0]} maxBarSize={24} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export const DONUT_COLORS = ["#8f7dfb", "#fd7a80", "#c9c0fe", "#5cc48a", "#ffb25c", "#7aa7ff"];

/** Income distribution donut with the total in the middle. */
export function Donut({ data, center, caption = "Collected", label = "Income distribution" }: { data: { name: string; amount: number }[]; center: string; caption?: string; label?: string }) {
  return (
    <div className="relative h-52 w-52 shrink-0" role="img" aria-label={label}>
      <ResponsiveContainer>
        <PieChart>
          <Pie data={data} dataKey="amount" nameKey="name" innerRadius="62%" outerRadius="100%" paddingAngle={2} stroke="none" isAnimationActive={false}>
            {data.map((_, i) => <Cell key={i} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />)}
          </Pie>
          <Tooltip formatter={(v, n) => [formatRWF(Number(v)), String(n)]} contentStyle={tip} />
        </PieChart>
      </ResponsiveContainer>
      <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xs text-muted">RWF</span>
        <span className="text-2xl font-bold text-navy-900">{center}</span>
        <span className="text-xs text-muted">{caption}</span>
      </span>
    </div>
  );
}
