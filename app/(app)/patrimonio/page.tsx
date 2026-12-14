import { ConfirmButton } from "@/components/ConfirmButton";
import { Trash2 } from "lucide-react";
import { createDebt, createInvestment, deleteDebt, deleteInvestment, payDebt, updateInvestment } from "@/app/actions";
import { Donut } from "@/components/Charts";
import { DebtSimulator } from "@/components/DebtSimulator";
import { QuotesButton } from "@/components/QuotesButton";
import { AddPanel, Dot, Empty, Field, Money, PageHeader, Progress, Section, Stat } from "@/components/kit";
import { getAccounts, getCardUsage } from "@/lib/data";
import { debtRemaining } from "@/lib/finance";
import { addMonths, brl, dateLabel, pct } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { INVESTMENT_COLORS, INVESTMENT_TYPES, type Debt, type Investment } from "@/lib/types";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Patrimônio" };

export default async function Patrimonio() {
  const { supabase } = await requireUser();
  const [accounts, usage, invRes, debtRes] = await Promise.all([
    getAccounts(supabase),
    getCardUsage(supabase),
    supabase.from("investments").select("*").order("current_value", { ascending: false }),
    supabase.from("debts").select("*").order("created_at"),
  ]);
  const investments = (invRes.data ?? []) as Investment[];
  const debts = (debtRes.data ?? []) as Debt[];

  const contas = accounts.reduce((s, a) => s + a.balance, 0);
  const investido = investments.reduce((s, i) => s + Number(i.invested_amount), 0);
  const atual = investments.reduce((s, i) => s + Number(i.current_value), 0);
  const cartoes = [...usage.values()].reduce((s, v) => s + Math.max(0, v), 0);
  const dividas = debts.reduce((s, d) => s + debtRemaining(d), 0);
  const ativos = contas + atual;
  const passivos = cartoes + dividas;

  const byType = Object.entries(
    investments.reduce<Record<string, number>>((acc, i) => ((acc[i.type] = (acc[i.type] ?? 0) + Number(i.current_value)), acc), {}),
  )
    .map(([type, value]) => ({ label: INVESTMENT_TYPES[type as Investment["type"]], color: INVESTMENT_COLORS[type as Investment["type"]], value }))
    .sort((a, b) => b.value - a.value);

  return (
    <>
      <PageHeader title="Patrimônio" subtitle="Investimentos, dívidas e patrimônio líquido" />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Patrimônio líquido" value={ativos - passivos} tone="auto" />
        <Stat label="Ativos" value={ativos} hint={`Contas ${brl(contas)} · Invest. ${brl(atual)}`} />
        <Stat label="Passivos" value={passivos} tone="neg" hint={`Cartões ${brl(cartoes)} · Dívidas ${brl(dividas)}`} />
        <Stat label="Rendimento da carteira" value={atual - investido} tone="auto" hint={investido > 0 ? pct(((atual - investido) / investido) * 100) : undefined} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Section title="Investimentos" action={<QuotesButton />}>
            <p className="mb-3 text-xl font-semibold"><Money v={atual} /></p>
            {investments.length === 0 ? (
              <Empty>Cadastre CDBs, Tesouro, ações, FIIs, cripto...</Empty>
            ) : (
              <>
                <div className="mb-4"><Donut items={byType} /></div>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {investments.map((i) => {
                    const rend = Number(i.current_value) - Number(i.invested_amount);
                    const rendPct = Number(i.invested_amount) > 0 ? (rend / Number(i.invested_amount)) * 100 : 0;
                    return (
                      <li key={i.id}>
                        <details className="group py-2.5">
                          <summary className="flex cursor-pointer list-none items-center gap-3">
                            <Dot color={INVESTMENT_COLORS[i.type]} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium">{i.name}</p>
                              <p className="muted text-xs">
                                {INVESTMENT_TYPES[i.type]}{i.institution && ` · ${i.institution}`}
                                {i.ticker && ` · ${i.ticker}`}{i.quantity ? ` × ${Number(i.quantity).toLocaleString("pt-BR", { maximumFractionDigits: 8 })}` : ""}
                              </p>
                            </div>
                            <div className="text-right">
                              <Money v={Number(i.current_value)} className="block text-sm font-medium" />
                              <span className={`text-xs ${rend >= 0 ? "pos" : "neg"}`}>{rend >= 0 ? "+" : ""}{pct(rendPct)}</span>
                            </div>
                          </summary>
                          <div className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                            <p className="muted mb-2 text-xs">
                              Investido <Money v={Number(i.invested_amount)} /> · atualizado em {dateLabel(i.updated_at.slice(0, 10), true)}
                              {i.price_updated_at && " (cotação automática)"}
                            </p>
                            <form action={updateInvestment} className="grid grid-cols-2 gap-2">
                              <input type="hidden" name="id" value={i.id} />
                              <Field label="Novo aporte (+) / resgate (−)"><input name="aporte" inputMode="decimal" className="input" placeholder="0,00" /></Field>
                              <Field label="Valor atual (R$)"><input name="current_value" inputMode="decimal" className="input" placeholder={Number(i.current_value).toFixed(2).replace(".", ",")} /></Field>
                              <Field label="Código (ticker)"><input name="ticker" defaultValue={i.ticker ?? ""} className="input uppercase" placeholder="PETR4, BTC" /></Field>
                              <Field label="Quantidade"><input name="quantity" inputMode="decimal" defaultValue={i.quantity ? String(i.quantity).replace(".", ",") : ""} className="input" /></Field>
                              <SubmitButton className="btn-soft col-span-2">Atualizar</SubmitButton>
                            </form>
                            <form action={deleteInvestment} className="mt-2">
                              <input type="hidden" name="id" value={i.id} />
                              <ConfirmButton className="btn-ghost !text-rose-600"><Trash2 size={12} /> Excluir investimento</ConfirmButton>
                            </form>
                          </div>
                        </details>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </Section>

          <AddPanel label="Novo investimento">
            <form action={createInvestment} className="grid grid-cols-2 gap-3">
              <Field label="Nome" className="col-span-2"><input name="name" className="input" placeholder="Ex.: CDB 110% CDI, PETR4, MXRF11" required /></Field>
              <Field label="Tipo">
                <select name="type" className="input">{Object.entries(INVESTMENT_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </Field>
              <Field label="Instituição"><input name="institution" className="input" placeholder="Ex.: XP, Nubank" /></Field>
              <Field label="Código (opcional)"><input name="ticker" className="input uppercase" placeholder="PETR4, MXRF11, BTC" /></Field>
              <Field label="Quantidade (opcional)"><input name="quantity" inputMode="decimal" className="input" placeholder="cotas ou moedas" /></Field>
              <Field label="Valor investido (R$)"><input name="invested_amount" inputMode="decimal" className="input" required /></Field>
              <Field label="Valor atual (R$)"><input name="current_value" inputMode="decimal" className="input" placeholder="igual ao investido" /></Field>
              <p className="muted col-span-2 text-xs">Com código e quantidade, ações, FIIs, ETFs e cripto são atualizados pelo botão “Atualizar cotações”.</p>
              <SubmitButton className="btn col-span-2">Adicionar investimento</SubmitButton>
            </form>
          </AddPanel>
        </div>

        <div className="space-y-4">
          <Section title="Dívidas e financiamentos" action={<Money v={dividas} className="neg text-sm font-semibold" />}>
            {debts.length === 0 ? (
              <Empty>Empréstimos, financiamentos, acordos... cadastre para acompanhar a quitação.</Empty>
            ) : (
              <ul className="space-y-5">
                {debts.map((d) => {
                  const done = d.paid_installments >= d.total_installments;
                  const next = d.first_due_date ? addMonths(d.first_due_date, d.paid_installments) : null;
                  const end = d.first_due_date ? addMonths(d.first_due_date, d.total_installments - 1) : null;
                  return (
                    <li key={d.id}>
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate font-medium">{d.name}</p>
                        <Money v={debtRemaining(d)} className="text-sm font-semibold" />
                      </div>
                      <p className="muted mb-1 text-xs">
                        {d.creditor && `${d.creditor} · `}
                        {d.paid_installments}/{d.total_installments} parcelas de <span className="money">{brl(Number(d.installment_amount))}</span>
                        {d.interest_rate != null && ` · ${pct(Number(d.interest_rate))} a.m.`}
                      </p>
                      <Progress value={d.paid_installments} max={d.total_installments} color="#059669" />
                      <p className="muted mt-1 text-xs">
                        {done ? "Quitada 🎉" : <>{next && <>Próxima: {dateLabel(next, true)} · </>}{end && <>Termina em {dateLabel(end, true)}</>}</>}
                      </p>
                      {!done && (
                        <DebtSimulator pmt={Number(d.installment_amount)} rate={d.interest_rate != null ? Number(d.interest_rate) : null} remaining={d.total_installments - d.paid_installments} />
                      )}
                      <div className="mt-2 flex items-center gap-1">
                        {!done && (
                          <form action={payDebt} className="flex flex-1 items-center gap-1">
                            <input type="hidden" name="id" value={d.id} />
                            <select name="account_id" className="input !py-1 text-xs">
                              <option value="">Só marcar como paga</option>
                              {accounts.map((a) => <option key={a.id} value={a.id}>Debitar de {a.name}</option>)}
                            </select>
                            <SubmitButton className="btn-soft !py-1">Pagar parcela</SubmitButton>
                          </form>
                        )}
                        <form action={deleteDebt}>
                          <input type="hidden" name="id" value={d.id} />
                          <ConfirmButton title="Excluir dívida" confirm="Excluir?"><Trash2 size={14} /></ConfirmButton>
                        </form>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          <AddPanel label="Nova dívida">
            <form action={createDebt} className="grid grid-cols-2 gap-3">
              <Field label="Nome" className="col-span-2"><input name="name" className="input" placeholder="Ex.: Financiamento do carro" required /></Field>
              <Field label="Credor"><input name="creditor" className="input" placeholder="Ex.: Banco X" /></Field>
              <Field label="Valor da parcela (R$)"><input name="installment_amount" inputMode="decimal" className="input" required /></Field>
              <Field label="Total de parcelas"><input name="total_installments" type="number" min={1} className="input" required /></Field>
              <Field label="Parcelas já pagas"><input name="paid_installments" type="number" min={0} defaultValue={0} className="input" /></Field>
              <Field label="Juros (% a.m.)"><input name="interest_rate" inputMode="decimal" className="input" placeholder="opcional" /></Field>
              <Field label="1º vencimento"><input name="first_due_date" type="date" className="input" /></Field>
              <SubmitButton className="btn col-span-2">Adicionar dívida</SubmitButton>
            </form>
          </AddPanel>
        </div>
      </div>
    </>
  );
}
