"use client";

import { useState } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { brl, monthLabel } from "@/lib/format";

const tick = { fill: "#8a93a1", fontSize: 11 };
const short = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k` : String(Math.round(v)));

function Box({ label, rows }: { label?: string; rows: { name: string; value: number; color: string }[] }) {
  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-[#12161d]">
      {label && <p className="mb-1 font-semibold">{label}</p>}
      {rows.map((r) => (
        <p key={r.name} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />
          {r.name} <b className="money n ml-auto pl-3">{brl(r.value)}</b>
        </p>
      ))}
    </div>
  );
}

/** Rosca de gastos por categoria, com legenda ao lado */
export function CategoryDonut({ items }: { items: { label: string; value: number; color: string }[] }) {
  const total = items.reduce((s, i) => s + i.value, 0);
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-44 w-44 shrink-0">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={items} dataKey="value" nameKey="label" innerRadius="64%" outerRadius="100%" paddingAngle={2} stroke="none" animationDuration={700}>
              {items.map((i) => <Cell key={i.label} fill={i.color} />)}
            </Pie>
            <Tooltip content={({ payload }) => payload?.[0] ? <Box rows={[{ name: String(payload[0].name), value: Number(payload[0].value), color: (payload[0].payload as { color: string }).color }]} /> : null} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div><p className="muted text-[11px]">Total</p><p className="money n text-base font-extrabold">{brl(total).replace(/,\d{2}$/, "")}</p></div>
        </div>
      </div>
      <ul className="grid w-full min-w-0 grid-cols-1 gap-2">
        {items.map((i) => (
          <li key={i.label} className="flex min-w-0 items-center gap-2 text-sm">
            <span className="h-2.5 w-2.5 shrink-0 rounded-[4px]" style={{ background: i.color }} />
            <span className="min-w-0 flex-1 truncate">{i.label}</span>
            <span className="muted shrink-0 text-xs">{total ? Math.round((i.value / total) * 100) : 0}%</span>
            <span className="money n shrink-0 text-sm font-bold">{brl(i.value).replace(/,\d{2}$/, "")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Fluxo de caixa: receitas x despesas por mês (barras agrupadas) */
export function CashflowBars({ data }: { data: { month: string; receitas: number; despesas: number }[] }) {
  const rows = data.map((d) => ({ ...d, label: monthLabel(d.month, true).split("/")[0] }));
  return (
    <div className="h-60 w-full">
      <ResponsiveContainer>
        <BarChart data={rows} barGap={3} margin={{ top: 8, right: 4, left: -6, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#8a93a1" strokeOpacity={0.18} />
          <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} />
          <YAxis tick={tick} axisLine={false} tickLine={false} tickFormatter={short} width={44} />
          <Tooltip cursor={{ fill: "#8a93a1", fillOpacity: 0.08 }}
            content={({ payload, label }) => payload?.length ? <Box label={String(label)} rows={payload.map((p) => ({ name: String(p.name), value: Number(p.value), color: String(p.color) }))} /> : null} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="receitas" name="Receitas" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={22} />
          <Bar dataKey="despesas" name="Despesas" fill="#fb923c" radius={[6, 6, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Evolução do patrimônio líquido (linha com área) */
export function NetWorthLine({ data }: { data: { month: string; value: number; estimated: boolean }[] }) {
  const rows = data.map((d) => ({ ...d, label: monthLabel(d.month, true).split("/")[0] }));
  return (
    <div className="h-52 w-full">
      <ResponsiveContainer>
        <AreaChart data={rows} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
          <defs>
            <linearGradient id="nw" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#10b981" stopOpacity={0.3} /><stop offset="1" stopColor="#10b981" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#8a93a1" strokeOpacity={0.18} />
          <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} />
          <YAxis tick={tick} axisLine={false} tickLine={false} tickFormatter={short} width={44} domain={["auto", "auto"]} />
          <Tooltip content={({ payload, label }) => payload?.[0] ? (
            <Box label={`${label}${(payload[0].payload as { estimated: boolean }).estimated ? " (estimado)" : ""}`} rows={[{ name: "Patrimônio", value: Number(payload[0].value), color: "#10b981" }]} />
          ) : null} />
          <Area type="monotone" dataKey="value" stroke="#059669" strokeWidth={3} fill="url(#nw)" dot={{ r: 3, fill: "#059669" }} activeDot={{ r: 5 }} animationDuration={800} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Evolução mensal de gasto por categoria, com chips para escolher quais mostrar */
export function CategoryTrend({
  months,
  series,
}: {
  months: string[];
  series: { id: string; label: string; color: string; values: number[] }[];
}) {
  const [on, setOn] = useState<string[]>(() => series.slice(0, 4).map((s) => s.id));
  const visible = series.filter((s) => on.includes(s.id));
  const rows = months.map((m, i) => {
    const r: Record<string, string | number> = { label: monthLabel(m, true).split("/")[0] };
    for (const s of visible) r[s.id] = Math.max(0, Math.round(s.values[i] * 100) / 100);
    return r;
  });
  const toggle = (id: string) => setOn((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {series.slice(0, 10).map((s) => {
          const active = on.includes(s.id);
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => toggle(s.id)}
              aria-pressed={active}
              className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition ${active ? "border-transparent bg-ink text-white dark:bg-white dark:text-ink" : "border-line text-sub dark:border-slate-700 dark:text-slate-400"}`}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.label}
            </button>
          );
        })}
      </div>
      <div className="h-64 w-full">
        <ResponsiveContainer>
          <LineChart data={rows} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#8a93a1" strokeOpacity={0.18} />
            <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} />
            <YAxis tick={tick} axisLine={false} tickLine={false} tickFormatter={short} width={44} />
            <Tooltip
              content={({ payload, label }) =>
                payload?.length ? (
                  <Box
                    label={String(label)}
                    rows={payload.map((p) => {
                      const s = series.find((x) => x.id === p.dataKey)!;
                      return { name: s.label, value: Number(p.value), color: s.color };
                    })}
                  />
                ) : null
              }
            />
            {visible.map((s) => (
              <Line key={s.id} type="monotone" dataKey={s.id} name={s.label} stroke={s.color} strokeWidth={2.5} dot={{ r: 2.5 }} activeDot={{ r: 5 }} animationDuration={600} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
