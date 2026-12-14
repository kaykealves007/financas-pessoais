import { brl, dateLabel, addDays } from "@/lib/format";
import type { Forecast } from "@/lib/insights";

/** Linha do saldo dia a dia até o fim do mês, a partir das pendências e faturas */
export function ForecastChart({ f, today }: { f: Forecast; today: string }) {
  const days: string[] = [];
  for (let d = today; d <= f.until && days.length < 62; d = addDays(d, 1)) days.push(d);
  let bal = f.current;
  // pendências atrasadas entram hoje
  const series = days.map((d, i) => {
    for (const it of f.items) if ((i === 0 && it.date <= d) || (i > 0 && it.date === d)) bal += it.value;
    return bal;
  });
  if (series.length < 2) return null;
  const min = Math.min(...series), max = Math.max(...series);
  const pad = (max - min) * 0.15 || Math.abs(max) * 0.05 || 1;
  const lo = min - pad, hi = max + pad;
  const W = 320, H = 110;
  const x = (i: number) => (i / (series.length - 1)) * W;
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H;
  const line = series.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const iMin = series.indexOf(min);
  const zeroY = lo < 0 && hi > 0 ? y(0) : null;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-28 w-full overflow-visible" role="img"
        aria-label={`Saldo vai de ${brl(series[0])} até ${brl(series[series.length - 1])}; menor valor ${brl(min)} em ${dateLabel(days[iMin])}`}>
        <defs>
          <linearGradient id="fc" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#10b981" stopOpacity=".28" /><stop offset="1" stopColor="#10b981" stopOpacity="0" />
          </linearGradient>
        </defs>
        {zeroY !== null && <line x1="0" x2={W} y1={zeroY} y2={zeroY} stroke="#dc2626" strokeDasharray="4 4" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        <path d={`${line} L${W} ${H} L0 ${H} Z`} fill="url(#fc)" />
        <path d={line} fill="none" stroke="#059669" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-2 flex justify-between text-xs">
        <span className="muted">Hoje <b className="money n text-ink dark:text-white">{brl(series[0])}</b></span>
        <span className={min < 0 ? "neg" : "muted"}>Menor {dateLabel(days[iMin])}</span>
        <span className="muted">Fim <b className="money n text-ink dark:text-white">{brl(series[series.length - 1])}</b></span>
      </div>
    </div>
  );
}
