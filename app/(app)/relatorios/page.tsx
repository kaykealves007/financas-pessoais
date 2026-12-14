import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, FileSpreadsheet, Target } from "lucide-react";
import { MonthBars, RankBars } from "@/components/Charts";
import { CategoryTrend } from "@/components/RCharts";
import { PrintButton } from "@/components/PrintButton";
import { Empty, Money, MonthNav, PageHeader, Progress, Section, Stat } from "@/components/kit";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { brl, dateLabel, monthFromParam, monthLabel, pct, today } from "@/lib/format";
import { getMonthReport, getYearReport, goalPlan, type CategoryCompare } from "@/lib/report";
import { requireUser } from "@/lib/supabase/server";
import type { Budget, Goal } from "@/lib/types";

export const metadata = { title: "Relatórios" };

const ABAS = ["mes", "tendencias", "ano", "metas"] as const;

function Delta({ v, pctv, invert = false }: { v: number; pctv: number | null; invert?: boolean }) {
  // Para despesas, subir é ruim (vermelho); para receitas/saldo, subir é bom
  if (Math.abs(v) < 0.005) return <span className="muted text-xs">igual</span>;
  const up = v > 0;
  const good = invert ? !up : up;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${good ? "pos" : "neg"}`}>
      {up ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
      {pctv === null ? "novo" : pct(Math.abs(pctv))}
    </span>
  );
}

function CompareCard({ label, atual, anterior, invert, hint }: { label: string; atual: number; anterior: number; invert?: boolean; hint?: string }) {
  const d = atual - anterior;
  const p = Math.abs(anterior) < 0.005 ? null : (d / Math.abs(anterior)) * 100;
  return (
    <div className="card up">
      <p className="muted text-xs">{label}</p>
      <p className="money n mt-1 text-xl font-extrabold md:text-2xl">{brl(atual)}</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px]">
        <Delta v={d} pctv={p} invert={invert} />
        <span className="muted">{hint ?? `antes ${brl(anterior)}`}</span>
      </p>
    </div>
  );
}

function MoverList({ title, items, up }: { title: string; items: CategoryCompare[]; up: boolean }) {
  return (
    <div>
      <p className="muted mb-2 text-xs font-semibold uppercase tracking-wide">{title}</p>
      {items.length === 0 ? (
        <p className="muted text-sm">Nenhuma.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((c) => (
            <li key={c.id} className="flex items-center gap-2 text-sm">
              <span className="h-2.5 w-2.5 shrink-0 rounded-[4px]" style={{ background: c.color }} />
              <span className="min-w-0 flex-1 truncate">{c.label}</span>
              <span className={`money n shrink-0 font-bold ${up ? "neg" : "pos"}`}>{up ? "+" : "−"}{brl(Math.abs(c.delta))}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function Relatorios({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = today();
  const aba = (ABAS as readonly string[]).includes(sp.aba ?? "") ? sp.aba! : "mes";
  const year = /^\d{4}$/.test(sp.ano ?? "") ? Number(sp.ano) : Number(t.slice(0, 4));
  const month = monthFromParam(sp.m);
  const { supabase } = await requireUser();
  const [r, mr, goalsRes, budgetsRes] = await Promise.all([
    getYearReport(supabase, year),
    getMonthReport(supabase, month, t),
    supabase.from("goals").select("*").order("created_at"),
    supabase.from("budgets").select("*"),
  ]);
  const goals = (goalsRes.data ?? []) as Goal[];
  const budgets = (budgetsRes.data ?? []) as Budget[];
  const { totals } = r;
  const maxCell = Math.max(1, ...r.byCategory.flatMap((c) => c.values));
  const mt = mr.totals;
  const mesNome = monthLabel(mr.month).toLowerCase();
  const antNome = monthLabel(mr.prevMonth).toLowerCase();

  const metaTotal = goals.reduce((s, g) => s + Number(g.target_amount), 0);
  const metaGuardado = goals.reduce((s, g) => s + Math.min(Number(g.current_amount), Number(g.target_amount)), 0);
  const porMesTotal = goals.reduce((s, g) => s + (goalPlan(g, t).porMes ?? 0), 0);
  const budgetRows = budgets
    .map((b) => {
      const c = mr.categories.find((x) => x.id === b.category_id);
      const cat = r.categories.find((x) => x.id === b.category_id);
      return { id: b.id, label: cat?.name ?? "Categoria", color: cat?.color ?? "#94a3b8", limite: Number(b.amount), gasto: Math.max(0, c?.atual ?? 0) };
    })
    .sort((a, b) => b.gasto / b.limite - a.gasto / a.limite);

  return (
    <>
      <PageHeader title="Relatórios" subtitle="Para onde vai o seu dinheiro" />

      <Tabs defaultValue={aba}>
        <TabsList className="print:hidden">
          <TabsTrigger value="mes">Mês</TabsTrigger>
          <TabsTrigger value="tendencias">Tendências</TabsTrigger>
          <TabsTrigger value="ano">Ano</TabsTrigger>
          <TabsTrigger value="metas">Metas</TabsTrigger>
        </TabsList>

        {/* ------------------------------ Mês ------------------------------ */}
        <TabsContent value="mes">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="muted text-sm">
              {mr.inProgress ? <>Mês em andamento: comparando até o dia {mr.day} de {antNome}.</> : <>Comparando com {antNome}.</>}
            </p>
            <MonthNav month={mr.month} base="/relatorios" extra={{ aba: "mes" }} />
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <CompareCard label={`Despesas em ${mesNome}`} atual={mt.despesas} anterior={mt.despesasAntAteDia} invert
              hint={mr.inProgress ? `até dia ${mr.day} de ${antNome.split(" ")[0]}: ${brl(mt.despesasAntAteDia)}` : undefined} />
            <CompareCard label="Receitas" atual={mt.receitas} anterior={mt.receitasAnt} />
            <CompareCard label="Sobra do mês" atual={mt.saldo} anterior={mt.saldoAnt} />
            <div className="card up">
              <p className="muted text-xs">Média de despesas (3 meses)</p>
              <p className="money n mt-1 text-xl font-extrabold md:text-2xl">{brl(mt.media3Despesas)}</p>
              <p className="muted mt-1 text-[11px]">
                {mt.media3Despesas > 0
                  ? mt.despesas > mt.media3Despesas
                    ? `Este mês está ${pct(((mt.despesas - mt.media3Despesas) / mt.media3Despesas) * 100)} acima`
                    : `Este mês está ${pct(((mt.media3Despesas - mt.despesas) / mt.media3Despesas) * 100)} abaixo`
                  : "Sem histórico ainda"}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Section title="O que mais mudou">
              <div className="grid gap-5">
                <MoverList title="Gastou mais" items={mr.subiram} up />
                <MoverList title="Gastou menos" items={mr.cairam} up={false} />
              </div>
            </Section>

            <Section title={`Categorias: ${mesNome} x ${antNome}`} className="lg:col-span-2">
              {mr.categories.length === 0 ? (
                <Empty>Sem despesas nestes dois meses.</Empty>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px] tabular-nums sm:text-sm">
                    <thead className="muted text-xs">
                      <tr className="text-right">
                        <th className="py-1 text-left font-medium">Categoria</th>
                        <th className="font-medium">Este mês</th>
                        <th className="pl-2 font-medium">Anterior</th>
                        <th className="pl-2 font-medium">Variação</th>
                        <th className="hidden font-medium sm:table-cell">Média 3m</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {mr.categories.map((c) => (
                        <tr key={c.id} className="text-right">
                          <td className="max-w-[7.5rem] truncate py-1.5 pr-1 text-left sm:max-w-none">
                            <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: c.color }} />
                            {c.label}
                          </td>
                          <td className="money font-semibold">{brl(c.atual)}</td>
                          <td className="money muted pl-2">{brl(c.anterior)}</td>
                          <td className="pl-2"><Delta v={c.delta} pctv={c.deltaPct} invert /></td>
                          <td className="money muted hidden sm:table-cell">{brl(c.media3)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>
          </div>
        </TabsContent>

        {/* --------------------------- Tendências --------------------------- */}
        <TabsContent value="tendencias">
          <div className="grid grid-cols-1 gap-4">
            <Section title={`Gasto por categoria · últimos ${mr.trend.months.length} meses`}>
              {mr.trend.series.length === 0 ? (
                <Empty>Sem despesas nos últimos 12 meses.</Empty>
              ) : (
                <>
                  <CategoryTrend months={mr.trend.months} series={mr.trend.series} />
                  <p className="muted mt-2 text-xs">Toque nas categorias para mostrar ou esconder. Estornos no cartão já estão descontados.</p>
                </>
              )}
            </Section>
            <Section title={`Média mensal por categoria (${mr.trend.months.length} meses)`}>
              {mr.trend.series.length === 0 ? <Empty>Nada por aqui.</Empty> : (
                <RankBars items={mr.trend.series.slice(0, 10).map((s) => ({ label: s.label, color: s.color, value: s.total / mr.trend.months.length }))} />
              )}
            </Section>
          </div>
        </TabsContent>

        {/* ------------------------------ Ano ------------------------------ */}
        <TabsContent value="ano">
          <div className="mb-4 flex flex-wrap items-center justify-end gap-1 print:hidden">
            <Link href={`/relatorios?aba=ano&ano=${year - 1}`} className="btn-soft !px-2" aria-label="Ano anterior"><ChevronLeft size={16} /></Link>
            <span className="min-w-12 text-center text-sm font-medium">{year}</span>
            <Link href={`/relatorios?aba=ano&ano=${year + 1}`} className="btn-soft !px-2" aria-label="Próximo ano"><ChevronRight size={16} /></Link>
            <a href={`/relatorios/exportar?ano=${year}`} className="btn-soft"><FileSpreadsheet size={14} /> Excel</a>
            <PrintButton />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Receitas no ano" value={totals.receitas} tone="pos" />
            <Stat label="Despesas no ano" value={totals.despesas} tone="neg" hint={`Média ${brl(totals.mediaDespesas)}/mês`} />
            <Stat label="Sobra no ano" value={totals.saldo} tone="auto" />
            <div className="card">
              <p className="muted text-xs">Taxa de poupança</p>
              <p className={`mt-1 text-lg font-semibold md:text-xl ${totals.poupanca >= 0 ? "pos" : "neg"}`}>{pct(totals.poupanca)}</p>
              <p className="muted mt-0.5 text-[11px]">da renda que sobrou</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Section title="Receitas x despesas por mês" className="lg:col-span-2">
              <MonthBars data={r.months} />
            </Section>
            <Section title="Para onde foi o dinheiro">
              {r.byCategory.length === 0 ? <Empty>Sem despesas neste ano.</Empty> : <RankBars items={r.byCategory.slice(0, 8).map((c) => ({ label: c.label, color: c.color, value: c.total }))} />}
            </Section>

            <Section title="Resumo mês a mês" className="lg:col-span-3">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm tabular-nums">
                  <thead className="muted text-xs">
                    <tr className="text-right"><th className="py-1 text-left font-medium">Mês</th><th className="font-medium">Receitas</th><th className="font-medium">Despesas</th><th className="font-medium">Saldo</th><th className="font-medium">Poupança</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {r.months.map((m) => (
                      <tr key={m.month} className="text-right">
                        <td className="py-1.5 text-left">{monthLabel(m.month)}</td>
                        <td className="pos money">{m.receitas ? brl(m.receitas) : "—"}</td>
                        <td className="neg money">{m.despesas ? brl(m.despesas) : "—"}</td>
                        <td><Money v={m.saldo} signed /></td>
                        <td className="muted">{m.receitas ? pct((m.saldo / m.receitas) * 100) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            <Section title="Despesas por categoria e mês" className="lg:col-span-3">
              {r.byCategory.length === 0 ? (
                <Empty>Sem despesas neste ano.</Empty>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-xs tabular-nums">
                    <thead className="muted">
                      <tr>
                        <th className="sticky left-0 bg-white py-1 text-left font-medium dark:bg-slate-900">Categoria</th>
                        {r.months.map((m) => <th key={m.month} className="px-1 text-right font-medium">{monthLabel(m.month, true).split("/")[0]}</th>)}
                        <th className="pl-2 text-right font-medium">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.byCategory.map((c) => (
                        <tr key={c.label} className="border-t border-slate-100 dark:border-slate-800">
                          <td className="sticky left-0 bg-white py-1.5 pr-2 font-medium whitespace-nowrap dark:bg-slate-900">
                            <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: c.color }} />{c.label}
                          </td>
                          {c.values.map((v, i) => (
                            <td key={i} className="money px-1 text-right" style={{ background: v ? `color-mix(in srgb, ${c.color} ${Math.round(8 + (v / maxCell) * 40)}%, transparent)` : undefined }}>
                              {v ? Math.round(v).toLocaleString("pt-BR") : ""}
                            </td>
                          ))}
                          <td className="money pl-2 text-right font-semibold">{Math.round(c.total).toLocaleString("pt-BR")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="muted mt-2 text-xs">Valores em reais, arredondados. Quanto mais forte a cor, maior o gasto.</p>
            </Section>

            <Section title="Para a declaração do IR" className="lg:col-span-3">
              {(() => {
                const ded = r.txs.filter((t) => {
                  const c = r.categories.find((c) => c.id === t.category_id)?.name;
                  return t.kind === "despesa" && (c === "Saúde" || c === "Educação" || (t.tags ?? []).includes("ir"));
                });
                const groups = ["Saúde", "Educação", "Marcados com #ir"].map((g) => {
                  const list = ded.filter((t) => {
                    const c = r.categories.find((c) => c.id === t.category_id)?.name;
                    return g === "Marcados com #ir" ? c !== "Saúde" && c !== "Educação" : c === g;
                  });
                  return { g, list, total: list.reduce((s, t) => s + Number(t.amount), 0) };
                });
                return (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      {groups.map((x) => (
                        <div key={x.g} className="rounded-2xl bg-mist p-3 dark:bg-white/5">
                          <p className="muted text-xs">{x.g}</p>
                          <p className="money n mt-0.5 text-sm font-extrabold sm:text-base">{brl(x.total)}</p>
                          <p className="muted text-[11px]">{x.list.length} lançamento(s)</p>
                        </div>
                      ))}
                    </div>
                    <p className="muted mt-3 text-xs">
                      Soma das categorias Saúde e Educação e de tudo que você marcar com a tag <b>#ir</b> em {year}. Guarde os comprovantes:
                      regras e limites de dedução mudam e são definidos pela Receita Federal. É uma referência, não orientação fiscal.
                      Use o botão Excel para levar a lista ao contador.
                    </p>
                  </>
                );
              })()}
            </Section>

            <Section title="10 maiores despesas do ano" className="lg:col-span-3">
              {r.biggest.length === 0 ? <Empty>Nada por aqui.</Empty> : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {r.biggest.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="min-w-0 truncate">
                        {t.description}
                        {t.installment_total && <span className="muted ml-1 text-xs">{t.installment_number}/{t.installment_total}</span>}
                        <span className="muted ml-2 text-xs">{dateLabel(t.date, true)} · {r.categories.find((c) => c.id === t.category_id)?.name ?? "Sem categoria"}</span>
                      </span>
                      <Money v={Number(t.amount)} className="shrink-0 font-medium" />
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </TabsContent>

        {/* ------------------------------ Metas ----------------------------- */}
        <TabsContent value="metas">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Stat label="Guardado nas metas" value={metaGuardado} tone="pos" hint={metaTotal ? `de ${brl(metaTotal)} (${pct((metaGuardado / metaTotal) * 100)})` : undefined} />
            <Stat label="Falta juntar" value={Math.max(0, metaTotal - metaGuardado)} />
            <div className="card up col-span-2 lg:col-span-1">
              <p className="muted text-xs">Para cumprir os prazos</p>
              <p className="money n mt-1 text-xl font-extrabold md:text-2xl">{brl(porMesTotal)}<span className="muted text-sm font-semibold">/mês</span></p>
              <p className="muted mt-1 text-[11px]">
                {mt.receitasAnt > 0 ? `Sua sobra em ${antNome.split(" ")[0]}: ${brl(mt.saldoAnt)}` : "Soma de todas as metas com prazo"}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Section title="Metas" action={<Link href="/planejamento" className="btn-ghost">Gerenciar</Link>}>
              {goals.length === 0 ? (
                <Empty>Nenhuma meta ainda. Crie uma em Planejar.</Empty>
              ) : (
                <ul className="space-y-4">
                  {goals.map((g) => {
                    const plan = goalPlan(g, t);
                    return (
                      <li key={g.id}>
                        <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                          <span className="flex min-w-0 items-center gap-2 font-semibold">
                            <Target size={15} style={{ color: g.color }} className="shrink-0" />
                            <span className="truncate">{g.name}</span>
                          </span>
                          <span className="money n shrink-0 text-xs font-bold">{brl(Number(g.current_amount))} <span className="muted font-medium">/ {brl(Number(g.target_amount))}</span></span>
                        </div>
                        <Progress value={Number(g.current_amount)} max={Number(g.target_amount)} color={g.color} />
                        <p className="mt-1.5 text-xs">
                          {plan.status === "concluida" && <span className="pos font-semibold">Meta concluída 🎉</span>}
                          {plan.status === "sem-prazo" && <span className="muted">{pct(plan.pct)} · faltam {brl(plan.falta)} · sem prazo definido</span>}
                          {plan.status === "atrasada" && <span className="neg font-semibold">Prazo vencido em {dateLabel(g.deadline!, true)} · faltam {brl(plan.falta)}</span>}
                          {plan.status === "no-prazo" && (
                            <span className="muted">
                              {pct(plan.pct)} · guarde <b className="money text-ink dark:text-white">{brl(plan.porMes!)}</b>/mês por {plan.mesesRestantes} {plan.mesesRestantes === 1 ? "mês" : "meses"} até {dateLabel(g.deadline!, true)}
                            </span>
                          )}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>

            <Section title={`Orçamentos de ${mesNome}`} action={<Link href="/planejamento" className="btn-ghost">Ajustar</Link>}>
              {budgetRows.length === 0 ? (
                <Empty>Nenhum orçamento definido. Defina limites por categoria em Planejar.</Empty>
              ) : (
                <ul className="space-y-3.5">
                  {budgetRows.map((b) => (
                    <li key={b.id}>
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                        <span className="flex min-w-0 items-center gap-2 font-medium">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-[4px]" style={{ background: b.color }} />
                          <span className="truncate">{b.label}</span>
                        </span>
                        <span className="money n shrink-0 text-xs font-bold">{brl(b.gasto)} <span className="muted font-medium">/ {brl(b.limite)}</span></span>
                      </div>
                      <Progress value={b.gasto} max={b.limite} />
                      <p className={`mt-1 text-xs ${b.gasto > b.limite ? "neg font-semibold" : "muted"}`}>
                        {b.gasto > b.limite ? `Estourou em ${brl(b.gasto - b.limite)}` : `Sobram ${brl(b.limite - b.gasto)} (${pct((b.gasto / b.limite) * 100)} usado)`}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </TabsContent>
      </Tabs>
    </>
  );
}
