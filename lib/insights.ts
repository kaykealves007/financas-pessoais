import type { DB } from "./supabase/server";
import { expenseOf, invoiceDueDate } from "./finance";
import { addDays, addMonths as addMonthsIso, dateLabel, monthEnd, monthStart, today, brl } from "./format";
import type { Account, Budget, Card, Category, Tx } from "./types";

export type Forecast = {
  until: string;
  current: number;
  receber: number;
  pagar: number;
  faturas: number;
  previsto: number;
  items: { label: string; date: string; value: number }[];
};

/** Saldo previsto em contas até uma data, somando pendências e faturas a vencer */
export async function getForecast(supabase: DB, accounts: Account[], cards: Card[], until = monthEnd(today())): Promise<Forecast> {
  const t = today();
  const [{ data: pend }, { data: inv }] = await Promise.all([
    supabase.from("transactions").select("*").eq("paid", false).is("card_id", null).lte("date", until).in("kind", ["receita", "despesa"]),
    cards.length
      ? supabase.from("card_invoices").select("*").in("card_id", cards.map((c) => c.id)).gte("invoice_month", monthStart(addDays(t, -40))).lte("invoice_month", monthStart(until))
      : Promise.resolve({ data: [] as { card_id: string; invoice_month: string; total: number; paid: number }[] }),
  ]);
  const txs = (pend ?? []) as Tx[];
  const receber = txs.filter((x) => x.kind === "receita").reduce((s, x) => s + Number(x.amount), 0);
  const pagar = txs.filter((x) => x.kind === "despesa").reduce((s, x) => s + Number(x.amount), 0);

  const items: Forecast["items"] = [];
  let faturas = 0;
  for (const i of inv ?? []) {
    const card = cards.find((c) => c.id === i.card_id);
    if (!card) continue;
    const due = invoiceDueDate(i.invoice_month, card.due_day);
    const rest = Number(i.total) - Number(i.paid);
    if (due > until || due < addDays(t, -40) || rest <= 0.009) continue;
    faturas += rest;
    items.push({ label: `Fatura ${card.name}`, date: due, value: -rest });
  }
  for (const x of txs) items.push({ label: x.description, date: x.date, value: x.kind === "receita" ? Number(x.amount) : -Number(x.amount) });
  items.sort((a, b) => a.date.localeCompare(b.date));

  const current = accounts.filter((a) => a.include_in_total !== false).reduce((s, a) => s + a.balance, 0);
  return { until, current, receber, pagar, faturas, previsto: current + receber - pagar - faturas, items };
}

export type Alert = { level: "alta" | "media"; text: string; href: string };

/** Avisos do dia: contas atrasadas ou a vencer, faturas, orçamentos estourados */
export async function getAlerts(
  supabase: DB,
  ctx: { cards: Card[]; categories: Category[]; budgets: Budget[]; monthTx: Tx[]; days?: number },
): Promise<Alert[]> {
  const t = today();
  const limit = addDays(t, ctx.days ?? 3);
  const alerts: Alert[] = [];

  const { data } = await supabase
    .from("transactions").select("*").eq("paid", false).is("card_id", null).eq("kind", "despesa").lte("date", limit).order("date");
  for (const x of (data ?? []) as Tx[]) {
    const late = x.date < t;
    alerts.push({
      level: late ? "alta" : "media",
      text: `${x.description} (${brl(x.amount)}) ${late ? `venceu em ${dateLabel(x.date)}` : x.date === t ? "vence hoje" : `vence ${dateLabel(x.date)}`}`,
      href: `/lancamentos?m=${x.date.slice(0, 7)}&st=pendente`,
    });
  }

  if (ctx.cards.length) {
    const { data: inv } = await supabase.from("card_invoices").select("*").in("card_id", ctx.cards.map((c) => c.id))
      .gte("invoice_month", monthStart(addDays(t, -40))).lte("invoice_month", monthStart(limit));
    for (const i of inv ?? []) {
      const card = ctx.cards.find((c) => c.id === i.card_id)!;
      const due = invoiceDueDate(i.invoice_month, card.due_day);
      const rest = Number(i.total) - Number(i.paid);
      if (rest <= 0.009 || due > limit || due < addDays(t, -40)) continue;
      alerts.push({
        level: due < t ? "alta" : "media",
        text: `Fatura ${card.name} (${brl(rest)}) ${due < t ? `venceu em ${dateLabel(due)}` : due === t ? "vence hoje" : `vence ${dateLabel(due)}`}`,
        href: `/contas/cartao/${card.id}?f=${i.invoice_month.slice(0, 7)}`,
      });
    }
  }

  const spent = new Map<string, number>();
  for (const x of ctx.monthTx) if (expenseOf(x) && x.category_id) spent.set(x.category_id, (spent.get(x.category_id) ?? 0) + expenseOf(x));
  for (const b of ctx.budgets) {
    const s = spent.get(b.category_id) ?? 0;
    const name = ctx.categories.find((c) => c.id === b.category_id)?.name ?? "Categoria";
    if (s > Number(b.amount)) alerts.push({ level: "alta", text: `Orçamento de ${name} estourado: ${brl(s)} de ${brl(b.amount)}`, href: "/planejamento" });
    else if (s > Number(b.amount) * 0.9) alerts.push({ level: "media", text: `${name} já usou ${Math.round((s / Number(b.amount)) * 100)}% do orçamento`, href: "/planejamento" });
  }
  return alerts.sort((a, b) => (a.level === b.level ? 0 : a.level === "alta" ? -1 : 1));
}

/**
 * Evolução do patrimônio nos últimos meses. Grava a foto do mês atual; meses sem foto
 * são estimados pela variação do saldo consolidado (investimentos e dívidas no valor atual).
 */
export async function getNetWorthSeries(supabase: DB, current: { patrimonio: number; saldoConsolidado: number }, months = 6) {
  const t = today();
  const m0 = monthStart(t);
  await supabase.from("net_worth_snapshots").upsert(
    { month: m0, value: Math.round(current.patrimonio * 100) / 100, updated_at: new Date().toISOString() },
    { onConflict: "user_id,month" },
  );
  const list = Array.from({ length: months }, (_, i) => addMonthsIso(m0, i - months + 1));
  const [{ data: snaps }, ...balances] = await Promise.all([
    supabase.from("net_worth_snapshots").select("month, value").gte("month", list[0]),
    ...list.map((m) => supabase.rpc("balance_at", { p_date: m === m0 ? t : monthEnd(m) })),
  ]);
  return list.map((m, i) => {
    const s = (snaps ?? []).find((x: { month: string }) => x.month === m);
    if (s) return { month: m, value: Number(s.value), estimated: false };
    const bal = Number(balances[i]?.data ?? current.saldoConsolidado);
    return { month: m, value: current.patrimonio - (current.saldoConsolidado - bal), estimated: true };
  });
}
