import { brl, monthLabel } from "@/lib/format";
import { Dot } from "./kit";

/** Barras verticais receitas x despesas por mês (SVG puro, sem JS no cliente) */
export function MonthBars({ data }: { data: { month: string; receitas: number; despesas: number }[] }) {
  const max = Math.max(1, ...data.flatMap((d) => [d.receitas, d.despesas]));
  const H = 120;
  return (
    <div>
      <div className={`flex h-[150px] items-end ${data.length > 6 ? "gap-0.5" : "gap-2"}`}>
        {data.map((d) => (
          <div key={d.month} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <div className="flex w-full items-end justify-center gap-1" style={{ height: H }}>
              <div
                className="w-1/3 max-w-5 rounded-t-[6px] bg-emerald-500"
                style={{ height: Math.max(2, (d.receitas / max) * H) }}
                title={`Receitas: ${brl(d.receitas)}`}
              />
              <div
                className="w-1/3 max-w-5 rounded-t-[6px] bg-orange-400"
                style={{ height: Math.max(2, (d.despesas / max) * H) }}
                title={`Despesas: ${brl(d.despesas)}`}
              />
            </div>
            <span className="muted max-w-full truncate text-[10px]">
              {data.length > 6 ? monthLabel(d.month, true).slice(0, 3) : monthLabel(d.month, true)}
            </span>
          </div>
        ))}
      </div>
      <div className="muted mt-2 flex gap-4 text-xs">
        <span className="flex items-center gap-1.5"><Dot color="#10b981" /> Receitas</span>
        <span className="flex items-center gap-1.5"><Dot color="#fb923c" /> Despesas</span>
      </div>
    </div>
  );
}

/** Ranking horizontal (despesas por categoria, carteira por tipo...) */
export function RankBars({ items, total }: { items: { label: string; value: number; color: string }[]; total?: number }) {
  const sum = total ?? items.reduce((s, i) => s + i.value, 0);
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.label}>
          <div className="mb-1 flex items-center justify-between gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-2 truncate"><Dot color={i.color} />{i.label}</span>
            <span className="shrink-0 tabular-nums">
              <span className="money n font-bold">{brl(i.value)}</span> <span className="muted text-xs">{sum > 0 ? Math.round((i.value / sum) * 100) : 0}%</span>
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#eef0f3] dark:bg-white/10">
            <div className="grow h-full rounded-full" style={{ width: `${(i.value / max) * 100}%`, background: i.color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Rosca com legenda */
export function Donut({ items, center }: { items: { label: string; value: number; color: string }[]; center?: string }) {
  const total = items.reduce((s, i) => s + i.value, 0);
  const r = 40;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 100 100" className="h-32 w-32 shrink-0 -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="14" className="stroke-[#eef0f3] dark:stroke-white/10" />
        {total > 0 &&
          items.map((i) => {
            const len = (i.value / total) * c;
            const el = (
              <circle key={i.label} className="ring" cx="50" cy="50" r={r} fill="none" stroke={i.color} strokeWidth="14"
                strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} />
            );
            offset += len;
            return el;
          })}
        {center && (
          <text x="50" y="50" className="fill-current text-[9px] font-semibold" textAnchor="middle" dominantBaseline="middle" transform="rotate(90 50 50)">
            {center}
          </text>
        )}
      </svg>
      <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
        {items.map((i) => (
          <li key={i.label} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2 truncate"><Dot color={i.color} />{i.label}</span>
            <span className="muted shrink-0 text-xs tabular-nums">{total > 0 ? Math.round((i.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Barra única empilhada + legenda em duas colunas (gastos do mês) */
export function StackBar({ items }: { items: { label: string; value: number; color: string }[] }) {
  const total = items.reduce((s, i) => s + i.value, 0) || 1;
  return (
    <div>
      <div className="flex h-3.5 gap-[3px] overflow-hidden rounded-full">
        {items.map((i, k) => (
          <div key={i.label} className="grow" style={{ width: `${(i.value / total) * 100}%`, background: i.color, animationDelay: `${0.2 + k * 0.07}s` }} />
        ))}
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
        {items.map((i) => (
          <li key={i.label} className="flex min-w-0 items-center gap-2 text-sm">
            <Dot color={i.color} />
            <span className="min-w-0 flex-1 truncate text-[#3b4350] dark:text-slate-300">{i.label}</span>
            <span className="money n shrink-0 font-bold">{brl(i.value).replace(/,\d{2}$/, "")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
