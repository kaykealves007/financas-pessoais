import { addMonths, monthEnd, monthStart } from "./format";
import type { DB } from "./supabase/server";
import { getCategories } from "./data";
import { expenseOf, incomeOf } from "./finance";
import type { Category, Tx } from "./types";

export type YearReport = {
  year: number;
  months: { month: string; receitas: number; despesas: number; saldo: number }[];
  totals: { receitas: number; despesas: number; saldo: number; poupanca: number; mediaDespesas: number };
  byCategory: { cat: Category | null; label: string; color: string; values: number[]; total: number }[];
  biggest: Tx[];
  txs: Tx[];
  categories: Category[];
};

export async function getYearReport(supabase: DB, year: number): Promise<YearReport> {
  const [categories, { data }] = await Promise.all([
    getCategories(supabase),
    supabase.from("transactions").select("*").gte("date", `${year}-01-01`).lte("date", `${year}-12-31`)
      .in("kind", ["receita", "despesa"]).order("date"),
  ]);
  const txs = (data ?? []) as Tx[];
  const months = Array.from({ length: 12 }, (_, i) => ({ month: `${year}-${String(i + 1).padStart(2, "0")}-01`, receitas: 0, despesas: 0, saldo: 0 }));
  const cat = new Map<string, number[]>();
  for (const t of txs) {
    const m = Number(t.date.slice(5, 7)) - 1;
    months[m].receitas += incomeOf(t);
    const v = expenseOf(t);
    if (v) {
      months[m].despesas += v;
      const k = t.category_id ?? "-";
      if (!cat.has(k)) cat.set(k, Array(12).fill(0));
      cat.get(k)![m] += v;
    }
  }
  for (const m of months) m.saldo = m.receitas - m.despesas;
  const receitas = months.reduce((s, m) => s + m.receitas, 0);
  const despesas = months.reduce((s, m) => s + m.despesas, 0);
  const active = months.filter((m) => m.receitas || m.despesas).length || 1;

  const byCategory = [...cat.entries()]
    .map(([id, values]) => {
      const c = categories.find((c) => c.id === id) ?? null;
      return { cat: c, label: c?.name ?? "Sem categoria", color: c?.color ?? "#94a3b8", values, total: values.reduce((a, b) => a + b, 0) };
    })
    .sort((a, b) => b.total - a.total);

  const biggest = txs.filter((t) => t.kind === "despesa").sort((a, b) => Number(b.amount) - Number(a.amount)).slice(0, 10);

  return {
    year,
    months,
    totals: {
      receitas,
      despesas,
      saldo: receitas - despesas,
      poupanca: receitas > 0 ? ((receitas - despesas) / receitas) * 100 : 0,
      mediaDespesas: despesas / active,
    },
    byCategory,
    biggest,
    txs,
    categories,
  };
}

/* ----------------------------- Relatório do mês ---------------------------- */


type Flow = Pick<Tx, "amount" | "kind" | "card_id" | "category_id" | "date">;

export type CategoryCompare = {
  id: string;
  label: string;
  color: string;
  atual: number;
  anterior: number;
  media3: number;
  delta: number; // atual - anterior
  deltaPct: number | null; // null quando o mês anterior foi zero
};

export type MonthReport = {
  month: string;
  prevMonth: string;
  inProgress: boolean;
  day: number;
  totals: {
    receitas: number;
    despesas: number;
    saldo: number;
    receitasAnt: number;
    despesasAnt: number;
    saldoAnt: number;
    despesasAntAteDia: number; // mês anterior até o mesmo dia (comparação justa com mês em andamento)
    media3Despesas: number;
  };
  categories: CategoryCompare[];
  subiram: CategoryCompare[];
  cairam: CategoryCompare[];
  trend: { months: string[]; series: { id: string; label: string; color: string; values: number[]; total: number }[] };
};

const pctChange = (a: number, b: number) => (Math.abs(b) < 0.005 ? null : ((a - b) / b) * 100);

/** Monta o comparativo do mês e a evolução de 12 meses a partir dos lançamentos (função pura) */
export function buildMonthReport(txs: Flow[], categories: Category[], month: string, todayIso: string): MonthReport {
  const m0 = monthStart(month);
  const prev = addMonths(m0, -1);
  const months = Array.from({ length: 12 }, (_, i) => addMonths(m0, i - 11));
  const idx = new Map(months.map((m, i) => [m, i]));
  const inProgress = monthStart(todayIso) === m0;
  const day = inProgress ? Number(todayIso.slice(8, 10)) : 31;

  const rec = Array(12).fill(0);
  const des = Array(12).fill(0);
  const byCat = new Map<string, number[]>();
  let despesasAntAteDia = 0;

  for (const t of txs) {
    const i = idx.get(monthStart(t.date));
    if (i === undefined) continue;
    rec[i] += incomeOf(t);
    const v = expenseOf(t);
    if (!v) continue;
    des[i] += v;
    const k = t.category_id ?? "-";
    if (!byCat.has(k)) byCat.set(k, Array(12).fill(0));
    byCat.get(k)![i] += v;
    if (i === 10 && Number(t.date.slice(8, 10)) <= day) despesasAntAteDia += v;
  }

  const meta = (id: string) => {
    const c = categories.find((c) => c.id === id);
    return { label: c?.name ?? "Sem categoria", color: c?.color ?? "#94a3b8" };
  };
  const avg3 = (vals: number[]) => (vals[10] + vals[9] + vals[8]) / 3;

  const cats: CategoryCompare[] = [...byCat.entries()]
    .map(([id, v]) => ({
      id,
      ...meta(id),
      atual: v[11],
      anterior: v[10],
      media3: avg3(v),
      delta: v[11] - v[10],
      deltaPct: pctChange(v[11], v[10]),
    }))
    .filter((c) => Math.abs(c.atual) > 0.005 || Math.abs(c.anterior) > 0.005)
    .sort((a, b) => b.atual - a.atual || b.anterior - a.anterior);

  const series = [...byCat.entries()]
    .map(([id, values]) => ({ id, ...meta(id), values, total: values.reduce((a, b) => a + b, 0) }))
    .filter((s) => s.total > 0.005)
    .sort((a, b) => b.total - a.total);

  // Não desenha meses antes do primeiro lançamento (evita linhas em zero sem sentido)
  const first = months.findIndex((_, i) => rec[i] > 0.005 || des[i] > 0.005);
  const start = first < 0 ? 11 : Math.min(first, 9); // mostra pelo menos 3 meses
  const trend = {
    months: months.slice(start),
    series: series.map((x) => ({ ...x, values: x.values.slice(start) })),
  };

  return {
    month: m0,
    prevMonth: prev,
    inProgress,
    day,
    totals: {
      receitas: rec[11],
      despesas: des[11],
      saldo: rec[11] - des[11],
      receitasAnt: rec[10],
      despesasAnt: des[10],
      saldoAnt: rec[10] - des[10],
      despesasAntAteDia: inProgress ? despesasAntAteDia : des[10],
      media3Despesas: (des[10] + des[9] + des[8]) / 3,
    },
    categories: cats,
    subiram: cats.filter((c) => c.delta > 0.005).sort((a, b) => b.delta - a.delta).slice(0, 3),
    cairam: cats.filter((c) => c.delta < -0.005).sort((a, b) => a.delta - b.delta).slice(0, 3),
    trend,
  };
}

export async function getMonthReport(supabase: DB, month: string, todayIso: string) {
  const m0 = monthStart(month);
  const [categories, { data }] = await Promise.all([
    getCategories(supabase),
    supabase.from("transactions").select("amount, kind, card_id, category_id, date")
      .gte("date", addMonths(m0, -11)).lte("date", monthEnd(m0)).in("kind", ["receita", "despesa"]),
  ]);
  return buildMonthReport((data ?? []) as Flow[], categories, m0, todayIso);
}

/* --------------------------------- Metas ---------------------------------- */

export type GoalPlan = {
  pct: number;
  falta: number;
  mesesRestantes: number | null;
  porMes: number | null; // quanto guardar por mês para chegar no prazo
  status: "concluida" | "atrasada" | "no-prazo" | "sem-prazo";
};

/** Quanto falta e quanto guardar por mês até o prazo (função pura) */
export function goalPlan(g: { target_amount: number | string; current_amount: number | string; deadline: string | null }, todayIso: string): GoalPlan {
  const alvo = Number(g.target_amount);
  const atual = Number(g.current_amount);
  const falta = Math.max(0, alvo - atual);
  const pct = alvo > 0 ? Math.min(100, (atual / alvo) * 100) : 0;
  if (falta < 0.005) return { pct: 100, falta: 0, mesesRestantes: null, porMes: null, status: "concluida" };
  if (!g.deadline) return { pct, falta, mesesRestantes: null, porMes: null, status: "sem-prazo" };
  const [ty, tm, td] = todayIso.split("-").map(Number);
  const [dy, dm, dd] = g.deadline.split("-").map(Number);
  let meses = (dy - ty) * 12 + (dm - tm) + (dd >= td ? 0 : -1);
  if (g.deadline < todayIso) return { pct, falta, mesesRestantes: 0, porMes: null, status: "atrasada" };
  meses = Math.max(1, meses + 1); // conta o mês atual
  return { pct, falta, mesesRestantes: meses, porMes: falta / meses, status: "no-prazo" };
}
