import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addMonths, brl, monthLabel } from "@/lib/format";
import { Icon } from "./Icon";

/** Valor em reais; some quando o usuário toca no olho */
export function Money({ v, signed, className = "" }: { v: number; signed?: boolean; className?: string }) {
  const tone = signed ? (v > 0 ? "pos" : v < 0 ? "neg" : "") : "";
  return <span className={`money n tabular-nums ${tone} ${className}`}>{brl(v)}</span>;
}

/** Texto com valores "R$ ..." que somem junto quando o olho está ligado */
export function MoneyText({ text }: { text: string }) {
  const parts = text.split(/(−?-?R\$\s?[\d.,]+(?:\s?mil)?)/);
  return <>{parts.map((p, i) => (i % 2 ? <span key={i} className="money">{p}</span> : p))}</>;
}

/** "R$ 11,3 mil" para caber em blocos estreitos */
export function compact(v: number) {
  const a = Math.abs(v);
  const s = a >= 1000
    ? `${(a / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`
    : a.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
  return `${v < 0 ? "−" : ""}R$ ${s}`;
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="up mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[26px] leading-tight md:text-3xl">{title}</h1>
        {subtitle && <p className="muted mt-0.5 text-sm"><MoneyText text={subtitle} /></p>}
      </div>
      {action}
    </div>
  );
}

export function Section({
  title,
  action,
  children,
  className = "",
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`card up p-5 ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-base">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Stat({ label, value, tone, hint }: { label: string; value: number; tone?: "pos" | "neg" | "auto"; hint?: string }) {
  const cls = tone === "auto" ? (value >= 0 ? "pos" : "neg") : tone ?? "";
  return (
    <div className="card up">
      <p className="muted text-xs">{label}</p>
      <p className={`money n mt-1 text-xl font-extrabold md:text-2xl ${cls}`}>{brl(value)}</p>
      {hint && <p className="muted mt-1 text-[11px] leading-snug"><MoneyText text={hint} /></p>}
    </div>
  );
}

export function Progress({ value, max, color, thick }: { value: number; max: number; color?: string; thick?: boolean }) {
  const ratio = max > 0 ? value / max : 0;
  // orçamento: verde < 70%, amarelo 70–90%, vermelho > 90%
  const auto = ratio > 0.9 ? "#dc2626" : ratio >= 0.7 ? "#f59e0b" : "#10b981";
  return (
    <div className={`${thick ? "h-2.5" : "h-2"} w-full overflow-hidden rounded-full bg-[#eef0f3] dark:bg-white/10`}>
      <div
        className="grow h-full rounded-full"
        style={{
          width: `${Math.min(ratio, 1) * 100}%`,
          background: color ?? auto,
        }}
      />
    </div>
  );
}

/** Anel de progresso (limite do cartão, metas) */
export function Ring({ value, max, color = "#10b981", size = 96, label }: { value: number; max: number; color?: string; size?: number; label?: string }) {
  const p = max > 0 ? Math.min(1, value / max) : 0;
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox="0 0 104 104" role="img" aria-label={`${Math.round(p * 100)}% ${label ?? ""}`} className="shrink-0">
      <circle cx="52" cy="52" r={r} fill="none" strokeWidth="12" className="stroke-[#eef0f3] dark:stroke-white/10" />
      <circle className="ring" cx="52" cy="52" r={r} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round"
        strokeDasharray={`${(c * p).toFixed(1)} ${c.toFixed(1)}`} transform="rotate(-90 52 52)" />
      <text x="52" y={label ? 50 : 58} textAnchor="middle" className="fill-current n" fontWeight="800" fontSize="20">{Math.round(p * 100)}%</text>
      {label && <text x="52" y="68" textAnchor="middle" className="fill-[#5b6472]" fontSize="11">{label}</text>}
    </svg>
  );
}

export function Dot({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-[4px]" style={{ background: color }} />;
}

/** Quadradinho com a inicial, tingido com a cor da categoria */
export function Avatar({ text, color, icon }: { text: string; color: string; icon?: string | null }) {
  return (
    <span
      className="n grid h-11 w-11 shrink-0 place-items-center rounded-[14px] text-[15px] font-extrabold"
      style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
    >
      {icon ? <Icon name={icon} size={20} /> : text.charAt(0).toUpperCase()}
    </span>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="muted rounded-2xl bg-mist p-5 text-center text-sm dark:bg-white/5">{children}</p>;
}

export function MonthNav({ month, base, extra = {} }: { month: string; base: string; extra?: Record<string, string> }) {
  const href = (m: string) => `${base}?${new URLSearchParams({ ...extra, m: m.slice(0, 7) })}`;
  return (
    <div className="flex items-center gap-1 rounded-2xl border border-line bg-white p-1 dark:border-slate-700 dark:bg-[#12161d]">
      <Link href={href(addMonths(month, -1))} className="grid h-9 w-9 place-items-center rounded-xl hover:bg-mist dark:hover:bg-white/10" aria-label="Mês anterior">
        <ChevronLeft size={18} />
      </Link>
      <span className="n min-w-20 text-center text-sm font-bold">{monthLabel(month, true)}</span>
      <Link href={href(addMonths(month, 1))} className="grid h-9 w-9 place-items-center rounded-xl hover:bg-mist dark:hover:bg-white/10" aria-label="Próximo mês">
        <ChevronRight size={18} />
      </Link>
    </div>
  );
}

/** Bloco recolhível para formulários de cadastro */
export function AddPanel({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="card up group p-5">
      <summary className="flex cursor-pointer list-none items-center justify-between text-[15px] font-bold">
        {label}
        <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-500 text-lg text-[#04281c] transition group-open:rotate-45">+</span>
      </summary>
      <div className="mt-4">{children}</div>
    </details>
  );
}

export function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

export const COLORS = ["#10b981", "#0891b2", "#2563eb", "#4f46e5", "#7c3aed", "#db2777", "#e11d48", "#ea580c", "#f59e0b", "#0e1116"];

export function ColorSelect({ name = "color", defaultValue }: { name?: string; defaultValue?: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {COLORS.map((c, i) => (
        <label key={c} className="cursor-pointer">
          <input type="radio" name={name} value={c} defaultChecked={defaultValue ? c === defaultValue.toLowerCase() : i === 0} className="peer sr-only" />
          <span className="block h-8 w-8 rounded-full ring-offset-2 peer-checked:ring-2 peer-checked:ring-ink dark:ring-offset-[#12161d] dark:peer-checked:ring-white" style={{ background: c }} />
        </label>
      ))}
    </div>
  );
}

/** Faixa do orçamento: verde < 70%, amarelo 70–90%, vermelho > 90% */
export function budgetTone(spent: number, limit: number) {
  const r = limit > 0 ? spent / limit : 0;
  if (r > 1) return { label: `Passou ${Math.round((r - 1) * 100)}%`, cls: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200", bar: "#dc2626" };
  if (r > 0.9) return { label: `${Math.round(r * 100)}%`, cls: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200", bar: "#dc2626" };
  if (r >= 0.7) return { label: `${Math.round(r * 100)}%`, cls: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200", bar: "#f59e0b" };
  return { label: `Folga ${compact(limit - spent)}`, cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200", bar: "#10b981" };
}
