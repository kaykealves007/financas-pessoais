import Link from "next/link";
import { ChevronLeft, ChevronRight, FileSpreadsheet } from "lucide-react";
import { MonthBars, RankBars } from "@/components/Charts";
import { PrintButton } from "@/components/PrintButton";
import { Empty, Money, PageHeader, Section, Stat } from "@/components/kit";
import { brl, dateLabel, monthLabel, pct, today } from "@/lib/format";
import { getYearReport } from "@/lib/report";
import { requireUser } from "@/lib/supabase/server";

export const metadata = { title: "Relatórios" };

export default async function Relatorios({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const year = /^\d{4}$/.test(sp.ano ?? "") ? Number(sp.ano) : Number(today().slice(0, 4));
  const { supabase } = await requireUser();
  const r = await getYearReport(supabase, year);
  const { totals } = r;
  const maxCell = Math.max(1, ...r.byCategory.flatMap((c) => c.values));

  return (
    <>
      <PageHeader
        title="Relatórios"
        subtitle={`Ano de ${year}`}
        action={
          <div className="flex flex-wrap items-center gap-1 print:hidden">
            <Link href={`/relatorios?ano=${year - 1}`} className="btn-soft !px-2" aria-label="Ano anterior"><ChevronLeft size={16} /></Link>
            <span className="min-w-12 text-center text-sm font-medium">{year}</span>
            <Link href={`/relatorios?ano=${year + 1}`} className="btn-soft !px-2" aria-label="Próximo ano"><ChevronRight size={16} /></Link>
            <a href={`/relatorios/exportar?ano=${year}`} className="btn-soft"><FileSpreadsheet size={14} /> Excel</a>
            <PrintButton />
          </div>
        }
      />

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
    </>
  );
}
