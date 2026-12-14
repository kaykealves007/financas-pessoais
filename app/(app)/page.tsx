import Link from "next/link";
import { ChevronRight, CreditCard } from "lucide-react";
import { togglePaid } from "@/app/actions";
import { Donut } from "@/components/Charts";
import { CashflowBars, CategoryDonut, NetWorthLine } from "@/components/RCharts";
import { ForecastChart } from "@/components/ForecastChart";
import { QuickActions } from "@/components/QuickActions";
import { InstallApp } from "@/components/InstallApp";
import { ReminderNotifier } from "@/components/Reminders";
import { Button } from "@/components/ui/button";
import { MoneyText } from "@/components/kit";
import { Avatar, Empty, Money, Progress, Ring, Section, compact } from "@/components/kit";
import { getAccounts, getCardUsage, getCards, getCategories, sourceName, syncRecurrences } from "@/lib/data";
import { debtRemaining, expenseOf, incomeOf, invoiceDueDate, invoiceMonth } from "@/lib/finance";
import { addDays, addMonths, brl, dateLabel, monthEnd, monthLabel, monthStart, today } from "@/lib/format";
import { getAlerts, getForecast, getNetWorthSeries } from "@/lib/insights";
import { requireUser } from "@/lib/supabase/server";
import { INVESTMENT_COLORS, INVESTMENT_TYPES, type Budget, type Debt, type Goal, type Investment, type Tx } from "@/lib/types";

export const metadata = { title: "Início" };

function greeting() {
  const h = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(new Date()));
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

export default async function Dashboard() {
  const { supabase, user } = await requireUser();
  await syncRecurrences(supabase);

  const t = today();
  const m0 = monthStart(t);
  const [accounts, cards, categories, usage, monthTxRes, summaryRes, upcomingRes, budgetsRes, goalsRes, invRes, debtsRes] =
    await Promise.all([
      getAccounts(supabase),
      getCards(supabase),
      getCategories(supabase),
      getCardUsage(supabase),
      supabase.from("transactions").select("*").gte("date", m0).lte("date", monthEnd(m0)),
      supabase.from("monthly_summary").select("*").gte("month", addMonths(m0, -5)).lte("month", m0),
      supabase.from("transactions").select("*").eq("paid", false).is("card_id", null).lte("date", addDays(t, 7)).order("date").limit(12),
      supabase.from("budgets").select("*"),
      supabase.from("goals").select("*").order("created_at"),
      supabase.from("investments").select("*"),
      supabase.from("debts").select("*"),
    ]);

  const [{ data: prevData }, { count: txCount }, { data: settings }] = await Promise.all([
    supabase.from("transactions").select("amount, kind, card_id, category_id").gte("date", addMonths(m0, -3)).lt("date", m0).in("kind", ["despesa", "receita"]),
    supabase.from("transactions").select("id", { count: "exact", head: true }),
    supabase.from("user_settings").select("alert_days").maybeSingle(),
  ]);
  const monthTx = (monthTxRes.data ?? []) as Tx[];
  const upcoming = (upcomingRes.data ?? []) as Tx[];
  const budgets = (budgetsRes.data ?? []) as Budget[];
  const goals = (goalsRes.data ?? []) as Goal[];
  const investments = (invRes.data ?? []) as Investment[];
  const debts = (debtsRes.data ?? []) as Debt[];

  const [forecast, alerts] = await Promise.all([
    getForecast(supabase, accounts, cards),
    getAlerts(supabase, { cards, categories, budgets, monthTx }),
  ]);

  const openInvoices = cards.map((c) => ({ card: c, month: invoiceMonth(t, c.closing_day, c.due_day) }));
  const { data: invData } = cards.length
    ? await supabase.from("card_invoices").select("*").in("card_id", cards.map((c) => c.id))
    : { data: [] };
  const invoiceOf = (cardId: string, month: string) => {
    const r = (invData ?? []).find((i) => i.card_id === cardId && i.invoice_month === month);
    return { total: Number(r?.total ?? 0), paid: Number(r?.paid ?? 0) };
  };

  const saldo = accounts.filter((a) => a.include_in_total !== false).reduce((s, a) => s + a.balance, 0);
  const saldoTodas = accounts.reduce((s, a) => s + a.balance, 0);
  const receitas = monthTx.reduce((s, x) => s + incomeOf(x), 0);
  const despesas = monthTx.reduce((s, x) => s + expenseOf(x), 0);
  const investido = investments.reduce((s, i) => s + Number(i.current_value), 0);
  const cartoes = [...usage.values()].reduce((s, v) => s + Math.max(0, v), 0);
  const dividas = debts.reduce((s, d) => s + debtRemaining(d), 0);
  const patrimonio = saldoTodas + investido - cartoes - dividas;
  const netWorth = await getNetWorthSeries(supabase, { patrimonio, saldoConsolidado: saldo });

  // Próximos vencimentos (7 dias): contas pendentes + faturas a vencer
  type Due = { key: string; label: string; meta: string; date: string; value: number; color: string; icon?: string | null; tx?: Tx; href?: string };
  const dues: Due[] = upcoming.map((x) => ({
    key: x.id, label: x.description, date: x.date, tx: x,
    meta: sourceName(x, accounts, cards),
    value: x.kind === "receita" ? Number(x.amount) : -Number(x.amount),
    color: categories.find((c) => c.id === x.category_id)?.color ?? "#64748b",
    icon: categories.find((c) => c.id === x.category_id)?.icon,
  }));
  for (const c of cards) {
    for (const r of invData ?? []) {
      if (r.card_id !== c.id) continue;
      const due = invoiceDueDate(r.invoice_month, c.due_day);
      const rest = Number(r.total) - Number(r.paid);
      if (rest > 0.009 && due <= addDays(t, 7) && due >= addDays(t, -40))
        dues.push({ key: `f${c.id}${r.invoice_month}`, label: `Fatura ${c.name}`, meta: "Cartão de crédito", date: due, value: -rest, color: c.color, icon: "credit-card", href: `/contas/cartao/${c.id}?f=${r.invoice_month.slice(0, 7)}` });
    }
  }
  dues.sort((a, b) => a.date.localeCompare(b.date));

  // Aviso no celular (se ligado em Ajustes): o que vence dentro da antecedência escolhida
  const alertDays = Math.min(Number(settings?.alert_days ?? 3), 7);
  const notices = dues
    .filter((d) => d.value < 0 && d.date <= addDays(t, alertDays))
    .map((d) => ({
      label: d.label,
      date: d.date,
      value: d.value,
      when: d.date < t ? "Atrasada" : d.date === t ? "Hoje" : d.date === addDays(t, 1) ? "Amanhã" : dateLabel(d.date).replace(/^[^,]+,\s*/, ""),
    }));

  const byCat = new Map<string, number>();
  for (const x of monthTx) if (expenseOf(x)) byCat.set(x.category_id ?? "-", (byCat.get(x.category_id ?? "-") ?? 0) + expenseOf(x));
  const catSorted = [...byCat.entries()]
    .map(([id, value]) => {
      const c = categories.find((c) => c.id === id);
      return { label: c?.name ?? "Sem categoria", color: c?.color ?? "#94a3b8", value };
    })
    .filter((c) => c.value > 0.009)
    .sort((a, b) => b.value - a.value);
  const catItems = catSorted.length > 6
    ? [...catSorted.slice(0, 5), { label: "Outros", color: "#94a3b8", value: catSorted.slice(5).reduce((s, c) => s + c.value, 0) }]
    : catSorted;

  // Fora do normal: categoria acima de 30% da média dos 3 meses anteriores
  const prevByCat = new Map<string, number>();
  for (const x of (prevData ?? []) as Tx[]) if (x.category_id && expenseOf(x)) prevByCat.set(x.category_id, (prevByCat.get(x.category_id) ?? 0) + expenseOf(x));
  const unusual = [...byCat.entries()]
    .map(([id, cur]) => ({ cat: categories.find((c) => c.id === id), cur, avg: (prevByCat.get(id) ?? 0) / 3 }))
    .filter((u) => u.cat && u.avg > 0 && u.cur > u.avg * 1.3 && u.cur - u.avg >= 50)
    .sort((a, b) => b.cur / b.avg - a.cur / a.avg)
    .slice(0, 4);

  // Primeiro acesso
  const steps = [
    { done: accounts.length > 1 || accounts.some((a) => a.name !== "Carteira"), label: "Cadastre suas contas", href: "/contas" },
    { done: cards.length > 0, label: "Cadastre seus cartões", href: "/contas" },
    { done: (txCount ?? 0) >= 5, label: "Lance ou importe suas movimentações", href: "/importar" },
    { done: budgets.length > 0, label: "Defina limites de orçamento", href: "/planejamento" },
  ];
  const showOnboarding = steps.some((x) => !x.done) && (txCount ?? 0) < 30;

  const months = Array.from({ length: 6 }, (_, i) => addMonths(m0, i - 5));
  const series = months.map((m) => {
    const r = (summaryRes.data ?? []).find((s) => s.month === m);
    return { month: m, receitas: Number(r?.receitas ?? 0), despesas: Number(r?.despesas ?? 0) };
  });

  const budgetRows = budgets
    .map((b) => {
      const c = categories.find((c) => c.id === b.category_id);
      return { name: c?.name ?? "—", color: c?.color ?? "#64748b", limit: Number(b.amount), spent: byCat.get(b.category_id) ?? 0 };
    })
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit)
    .slice(0, 5);

  const invByType = Object.entries(
    investments.reduce<Record<string, number>>((acc, i) => ((acc[i.type] = (acc[i.type] ?? 0) + Number(i.current_value)), acc), {}),
  ).map(([type, value]) => ({ label: INVESTMENT_TYPES[type as Investment["type"]], color: INVESTMENT_COLORS[type as Investment["type"]], value }));

  const name = (user.user_metadata?.name as string | undefined) ?? user.email?.split("@")[0] ?? "";

  return (
    <div className="space-y-5">
      <header className="up">
        <p className="muted text-sm">{greeting()},</p>
        <h1 className="text-[26px] capitalize leading-tight md:text-3xl">{name}</h1>
      </header>

      <InstallApp variant="banner" />
      <ReminderNotifier items={notices} today={t} />

      {showOnboarding && (
        <section className="card up border-2 border-dashed border-emerald-300 p-5 dark:border-emerald-800">
          <h2 className="text-lg">Comece por aqui</h2>
          <p className="muted mt-0.5 text-sm">Quatro passos para o sistema ficar com a sua cara.</p>
          <ol className="mt-4 grid gap-2 sm:grid-cols-2">
            {steps.map((x, i) => (
              <li key={x.label}>
                <Link href={x.href} className={`flex items-center gap-3 rounded-2xl p-3 transition ${x.done ? "bg-emerald-50 dark:bg-emerald-950/40" : "bg-mist hover:bg-[#e9ecf0] dark:bg-white/5"}`}>
                  <span className={`n grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-extrabold ${x.done ? "bg-emerald-500 text-[#04281c]" : "bg-white text-ink dark:bg-white/10 dark:text-white"}`}>{x.done ? "✓" : i + 1}</span>
                  <span className={`text-sm font-semibold ${x.done ? "text-emerald-800 line-through decoration-emerald-400 dark:text-emerald-200" : ""}`}>{x.label}</span>
                </Link>
              </li>
            ))}
          </ol>
          <p className="muted mt-3 text-xs">Quer ver antes como fica? <Link href="/ajustes" className="font-semibold text-emerald-700 underline dark:text-emerald-400">Carregue os dados de demonstração</Link>.</p>
        </section>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.25fr_1fr]">
        <section className="card-dark up relative overflow-hidden" style={{ animationDelay: ".04s" }}>
          <div aria-hidden="true" className="absolute -top-24 -right-28 h-56 w-56 rounded-full border-[38px] border-emerald-500 opacity-20" />
          <p className="text-[13px] text-[#a7b0be]">Saldo consolidado</p>
          <p className="money n mt-1.5 text-[38px] leading-none font-extrabold md:text-[44px]">{brl(saldo)}</p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs text-[#d1d7e0]">
            <span className="rounded-full bg-ink-2 px-3 py-1.5">
              Previsto {dateLabel(forecast.until).replace(/^[^,]+,\s*/, "")} <b className={`money n ${forecast.previsto < 0 ? "text-rose-300" : "text-emerald-400"}`}>{brl(forecast.previsto)}</b>
            </span>
            <span className="rounded-full bg-ink-2 px-3 py-1.5">
              Patrimônio <b className="money n text-emerald-400">{compact(patrimonio)}</b>
            </span>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <div className="rounded-[18px] bg-ink-3 px-3.5 py-3 dark:bg-black/30">
              <p className="text-xs text-[#a7b0be]">Entrou em {monthLabel(m0, true).split("/")[0].toLowerCase()}</p>
              <p className="money n mt-0.5 text-lg font-bold text-emerald-400">{brl(receitas)}</p>
            </div>
            <div className="rounded-[18px] bg-ink-3 px-3.5 py-3 dark:bg-black/30">
              <p className="text-xs text-[#a7b0be]">Saiu</p>
              <p className="money n mt-0.5 text-lg font-bold text-orange-300">{brl(despesas)}</p>
            </div>
          </div>
        </section>

        <div className="flex min-w-0 flex-col gap-5">
          <QuickActions />
          {alerts.length > 0 ? (
            <section className="up rounded-[22px] border border-orange-200 bg-orange-50 p-4 dark:border-orange-900 dark:bg-orange-950/40" style={{ animationDelay: ".12s" }}>
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] text-orange-950 dark:text-orange-100">Precisa de você</h2>
                <span className="n rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-bold text-orange-800 dark:bg-orange-900 dark:text-orange-200">{alerts.length}</span>
              </div>
              <ul className="mt-3 space-y-2.5">
                {alerts.slice(0, 4).map((a, i) => (
                  <li key={i}>
                    <Link href={a.href} className="flex items-start gap-2.5 text-sm text-orange-950 dark:text-orange-100">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.level === "alta" ? "bg-rose-600" : "bg-orange-500"}`} />
                      <span className="flex-1"><MoneyText text={a.text} /></span>
                      <ChevronRight size={16} className="mt-0.5 shrink-0 opacity-50" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <section className="up rounded-[22px] bg-emerald-50 p-4 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
              Tudo em dia por aqui. Nenhuma conta atrasada ou orçamento estourado.
            </section>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {unusual.length > 0 && (
          <Section title="Fora do normal" className="lg:col-span-3" action={<span className="muted text-xs">vs. média 3 meses</span>}>
            <ul className="grid gap-2 sm:grid-cols-2">
              {unusual.map((u) => (
                <li key={u.cat!.id} className="flex items-center gap-3 rounded-2xl bg-mist p-3 dark:bg-white/5">
                  <Avatar text={u.cat!.name} color={u.cat!.color} icon={u.cat!.icon} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{u.cat!.name}</p>
                    <p className="muted text-xs"><Money v={u.cur} /> este mês · média <Money v={u.avg} /></p>
                  </div>
                  <span className="n shrink-0 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-extrabold text-rose-800 dark:bg-rose-950 dark:text-rose-200">+{Math.round((u.cur / u.avg - 1) * 100)}%</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title="Para onde foi" action={<span className="muted text-xs">{monthLabel(m0)}</span>}>
          {catItems.length === 0 ? <Empty>Sem despesas neste mês.</Empty> : <CategoryDonut items={catItems} />}
        </Section>

        <Section title="Saldo até o fim do mês" className="lg:col-span-2"
          action={<span className={`text-xs font-semibold ${forecast.previsto < 0 ? "neg" : "pos"}`}>{forecast.previsto < 0 ? "Vai faltar" : "Fecha no azul"}</span>}>
          <ForecastChart f={forecast} today={t} />
          <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-2xl bg-mist p-2.5 dark:bg-white/5"><dt className="muted">A receber</dt><dd className="money n pos mt-0.5 text-sm font-bold">{compact(forecast.receber)}</dd></div>
            <div className="rounded-2xl bg-mist p-2.5 dark:bg-white/5"><dt className="muted">A pagar</dt><dd className="money n neg mt-0.5 text-sm font-bold">{compact(forecast.pagar)}</dd></div>
            <div className="rounded-2xl bg-mist p-2.5 dark:bg-white/5"><dt className="muted">Faturas</dt><dd className="money n neg mt-0.5 text-sm font-bold">{compact(forecast.faturas)}</dd></div>
          </dl>
        </Section>

        <Section title="Vencimentos · 7 dias" className="lg:col-span-2" action={<Link href="/lancamentos?st=pendente" className="btn-ghost">Pendentes</Link>}>
          {dues.length === 0 ? (
            <Empty>Nada vencendo nos próximos 7 dias.</Empty>
          ) : (
            <ul className="-mx-2">
              {dues.map((d) => {
                const late = d.date < t;
                return (
                  <li key={d.key} className="flex items-center gap-3 rounded-2xl px-2 py-2">
                    <Avatar text={d.label} color={d.color} icon={d.icon} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">{d.label}</p>
                      <p className={`text-xs ${late ? "neg font-semibold" : "muted"}`}>
                        {late ? "Atrasada · " : d.date === t ? "Hoje · " : ""}{dateLabel(d.date).replace(/^[^,]+,\s*/, "")} · {d.meta}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Money v={d.value} signed className="text-[15px] font-bold" />
                      {d.tx ? (
                        <form action={togglePaid}>
                          <input type="hidden" name="id" value={d.tx.id} />
                          <input type="hidden" name="paid" value="1" />
                          <Button variant="soft" size="xs">{d.tx.kind === "receita" ? "Recebi" : "Paguei"}</Button>
                        </form>
                      ) : (
                        <Button asChild variant="dark" size="xs"><Link href={d.href!}>Pagar fatura</Link></Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section title="Faturas abertas" action={<Link href="/contas" className="btn-ghost">Cartões</Link>}>
          {cards.length === 0 ? (
            <Empty>Cadastre seus cartões em Contas.</Empty>
          ) : (
            <ul className="space-y-3">
              {openInvoices.map(({ card, month }) => {
                const inv = invoiceOf(card.id, month);
                const used = usage.get(card.id) ?? 0;
                return (
                  <li key={card.id}>
                    <Link href={`/contas/cartao/${card.id}?f=${month.slice(0, 7)}`}
                      className="relative block overflow-hidden rounded-[20px] p-4 text-white transition active:scale-[.99]" style={{ background: card.color }}>
                      <span aria-hidden="true" className="absolute -right-8 -bottom-12 h-32 w-32 rounded-full bg-white/10" />
                      <span className="flex items-center justify-between text-sm font-bold"><span className="n flex items-center gap-2"><CreditCard size={16} />{card.name}</span><ChevronRight size={16} /></span>
                      <span className="money n mt-2 block text-2xl font-extrabold">{brl(inv.total - inv.paid)}</span>
                      <span className="block text-xs opacity-80">Vence {dateLabel(invoiceDueDate(month, card.due_day))}
                        {Number(card.credit_limit) > 0 && <> · livre {compact(Number(card.credit_limit) - used)}</>}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section title="Fluxo de caixa · 6 meses" className="lg:col-span-2">
          <CashflowBars data={series} />
        </Section>

        <Section title="Evolução do patrimônio" className="lg:col-span-2"
          action={<span className="muted text-xs">{netWorth.some((p) => p.estimated) ? "parte estimada" : "6 meses"}</span>}>
          <NetWorthLine data={netWorth} />
        </Section>

        <Section title="Orçamento do mês" action={<Link href="/planejamento" className="btn-ghost">Ajustar</Link>}>
          {budgetRows.length === 0 ? (
            <Empty>Defina limites por categoria em Planejar.</Empty>
          ) : (
            <ul className="space-y-4">
              {budgetRows.map((b) => (
                <li key={b.name}>
                  <div className="mb-1.5 flex justify-between gap-2 text-sm">
                    <span className="truncate font-semibold">{b.name}</span>
                    <span className="muted shrink-0 text-xs"><Money v={b.spent} /> / {compact(b.limit)}</span>
                  </div>
                  <Progress value={b.spent} max={b.limit} />
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Metas" action={<Link href="/planejamento?aba=metas" className="btn-ghost">Ver metas</Link>}>
          {goals.length === 0 ? (
            <Empty>Crie sua primeira meta em Planejar.</Empty>
          ) : (
            <ul className="space-y-3">
              {goals.slice(0, 3).map((g) => (
                <li key={g.id} className="flex items-center gap-3">
                  <Ring value={Number(g.current_amount)} max={Number(g.target_amount)} color={g.color} size={56} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{g.name}</p>
                    <p className="muted text-xs"><Money v={Number(g.current_amount)} /> de {compact(Number(g.target_amount))}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Investimentos" action={<Link href="/patrimonio" className="btn-ghost">Patrimônio</Link>}>
          {invByType.length === 0 ? (
            <Empty>Nenhum investimento cadastrado.</Empty>
          ) : (
            <>
              <p className="mb-3 text-2xl font-extrabold"><Money v={investido} /></p>
              <Donut items={invByType} />
            </>
          )}
        </Section>
      </div>
    </div>
  );
}
