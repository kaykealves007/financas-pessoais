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
