import { ConfirmButton } from "@/components/ConfirmButton";
import { Trash2 } from "lucide-react";
import { contributeGoal, createGoal, deleteGoal, saveBudget } from "@/app/actions";
import { AddPanel, ColorSelect, Dot, Empty, Field, Money, MonthNav, PageHeader, Progress, Ring, Section, budgetTone, compact } from "@/components/kit";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getAccounts, getCategories } from "@/lib/data";
import { expenseOf, incomeOf } from "@/lib/finance";
import { brl, dateLabel, monthEnd, monthFromParam, monthLabel, parts, today } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import type { Budget, Goal, Tx } from "@/lib/types";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Planejamento" };

function monthsUntil(deadline: string) {
  const [y1, m1] = parts(today());
  const [y2, m2] = parts(deadline);
  return Math.max(1, (y2 - y1) * 12 + (m2 - m1));
}

export default async function Planejamento({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const month = monthFromParam(sp.m);
  const { supabase } = await requireUser();
  const [categories, budgetsRes, goalsRes, txRes, accounts] = await Promise.all([
    getCategories(supabase),
    supabase.from("budgets").select("*"),
    supabase.from("goals").select("*").order("created_at"),
    supabase.from("transactions").select("amount, kind, category_id, card_id").gte("date", month).lte("date", monthEnd(month)).in("kind", ["despesa", "receita"]),
    getAccounts(supabase),
  ]);
  const budgets = (budgetsRes.data ?? []) as Budget[];
  const goals = (goalsRes.data ?? []) as Goal[];
  const txs = (txRes.data ?? []) as Pick<Tx, "amount" | "kind" | "category_id" | "card_id">[];

  const spent = new Map<string, number>();
  for (const t of txs) if (expenseOf(t) && t.category_id) spent.set(t.category_id, (spent.get(t.category_id) ?? 0) + expenseOf(t));
  const receitas = txs.reduce((s, t) => s + incomeOf(t), 0);

  const expenseCats = categories.filter((c) => c.kind === "despesa");
  const rows = expenseCats
    .map((c) => ({ cat: c, limit: Number(budgets.find((b) => b.category_id === c.id)?.amount ?? 0), spent: spent.get(c.id) ?? 0 }))
    .sort((a, b) => (b.limit > 0 ? 1 : 0) - (a.limit > 0 ? 1 : 0) || b.spent - a.spent);
  const totalLimit = rows.reduce((s, r) => s + r.limit, 0);
  const totalSpentBudgeted = rows.filter((r) => r.limit > 0).reduce((s, r) => s + r.spent, 0);

  return (
    <>
      <PageHeader title="Planejamento" subtitle="Orçamento mensal e metas" action={<MonthNav month={month} base="/planejamento" />} />

      <Tabs defaultValue={sp.aba === "metas" ? "metas" : "orcamento"} className="mx-auto max-w-3xl">
        <TabsList>
          <TabsTrigger value="orcamento">Orçamento</TabsTrigger>
          <TabsTrigger value="metas">Metas · {goals.length}</TabsTrigger>
        </TabsList>
        <TabsContent value="orcamento">
        <Section
          title="Orçamento por categoria"
        >
          {totalLimit > 0 && (
            <div className="card-dark mb-5">
              <p className="text-[13px] text-[#a7b0be]">Restam no orçamento de {monthLabel(month).split(" ")[0].toLowerCase()}</p>
              <p className={`money n mt-1 text-[34px] leading-none font-extrabold ${totalLimit - totalSpentBudgeted >= 0 ? "text-emerald-400" : "text-rose-300"}`}>{brl(totalLimit - totalSpentBudgeted)}</p>
              <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-ink-2">
                <div className="grow h-full rounded-full" style={{ width: `${Math.min(100, (totalSpentBudgeted / totalLimit) * 100)}%`, background: budgetTone(totalSpentBudgeted, totalLimit).bar }} />
              </div>
              <p className="mt-2 text-xs text-[#a7b0be]">
                <span className="money">{brl(totalSpentBudgeted)}</span> de <span className="money">{brl(totalLimit)}</span>
                {receitas > 0 && <> · {Math.round((totalLimit / receitas) * 100)}% das receitas</>}
              </p>
            </div>
          )}
          <ul className="space-y-5">
            {rows.map(({ cat, limit, spent }) => (
              <li key={cat.id}>
                <div className="mb-1 flex items-center gap-2">
                  <Dot color={cat.color} />
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{cat.name}</span>
                  {limit > 0 && <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${budgetTone(spent, limit).cls}`}>{budgetTone(spent, limit).label}</span>}
                </div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="money n muted text-xs">{brl(spent)}{limit > 0 && <> de {brl(limit)}</>}</p>
                  <form action={saveBudget} className="flex items-center gap-1">
                    <input type="hidden" name="category_id" value={cat.id} />
                    <input name="amount" inputMode="decimal" defaultValue={limit ? limit.toFixed(2).replace(".", ",") : ""} placeholder="Limite"
                      aria-label={`Limite de ${cat.name}`} className="input !h-9 !w-24 !rounded-xl !px-2 text-right !text-xs" />
                    <SubmitButton className="btn-soft !h-9 !px-3">OK</SubmitButton>
                  </form>
                </div>
                {limit > 0 && <Progress value={spent} max={limit} />}
              </li>
            ))}
          </ul>
          <p className="muted mt-4 text-xs">Cores: verde abaixo de 70%, amarelo de 70% a 90%, vermelho acima de 90%. Deixe o limite vazio para remover o orçamento da categoria. Os limites valem para todos os meses.</p>
        </Section>

        </TabsContent>
        <TabsContent value="metas">
        <div className="space-y-4">
          <Section title="Metas">
            {goals.length === 0 ? (
              <Empty>Reserva de emergência, viagem, carro... crie sua primeira meta.</Empty>
            ) : (
              <ul className="space-y-6">
                {goals.map((g) => {
                  const cur = Number(g.current_amount);
                  const target = Number(g.target_amount);
                  const falta = Math.max(0, target - cur);
                  const porMes = g.deadline && falta > 0 ? falta / monthsUntil(g.deadline) : 0;
                  return (
                    <li key={g.id}>
                      <div className="flex items-center gap-4">
                        <Ring value={cur} max={target} color={g.color} size={84} />
                        <div className="min-w-0">
                          <h3 className="n truncate text-base font-extrabold">{g.name}</h3>
                          <p className="text-sm"><Money v={cur} /> <span className="muted">de {compact(target)}</span></p>
                          <p className="muted mt-0.5 text-xs">
                            {g.account_id && <>em {accounts.find((a) => a.id === g.account_id)?.name ?? "conta"} · </>}
                            {g.deadline && <>até {dateLabel(g.deadline, true)}</>}
                            {porMes > 0 && <> · guarde <b className="money">{brl(porMes)}</b>/mês</>}
                            {falta === 0 && <>Meta atingida 🎉</>}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center gap-1">
                        <form action={contributeGoal} className="flex flex-1 flex-wrap items-center gap-1">
                          <input type="hidden" name="id" value={g.id} />
                          <input name="amount" inputMode="decimal" placeholder="Valor" className="input !h-9 !w-24 !rounded-xl !px-2 !text-xs" required />
                          {g.account_id && (
                            <select name="other_account_id" className="input !h-9 !w-auto !rounded-xl !px-2 !text-xs" title="Conta de origem (guardar) ou destino (retirar)">
                              <option value="">Só registrar</option>
                              {accounts.filter((a) => a.id !== g.account_id).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                            </select>
                          )}
                          <SubmitButton name="op" value="guardar" className="btn-dark !h-9 !rounded-full !px-4 !text-[13px]">Guardar</SubmitButton>
                          <SubmitButton name="op" value="retirar" className="btn-soft !h-9">Retirar</SubmitButton>
                        </form>
                        <form action={deleteGoal}>
                          <input type="hidden" name="id" value={g.id} />
                          <ConfirmButton title="Excluir meta" confirm="Excluir?"><Trash2 size={14} /></ConfirmButton>
                        </form>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          <AddPanel label="Nova meta">
            <form action={createGoal} className="grid grid-cols-2 gap-3">
              <Field label="Nome" className="col-span-2"><input name="name" className="input" placeholder="Ex.: Reserva de emergência" required /></Field>
              <Field label="Valor da meta (R$)"><input name="target_amount" inputMode="decimal" className="input" required /></Field>
              <Field label="Já guardado (R$)"><input name="current_amount" inputMode="decimal" className="input" placeholder="0,00" /></Field>
              <Field label="Prazo (opcional)"><input name="deadline" type="date" className="input" /></Field>
              <Field label="Dinheiro guardado em">
                <select name="account_id" className="input">
                  <option value="">Nenhuma conta</option>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Field>
              <div className="col-span-2"><span className="label">Cor</span><ColorSelect defaultValue="#0891b2" /></div>
              <SubmitButton className="btn col-span-2">Criar meta</SubmitButton>
            </form>
          </AddPanel>
        </div>
        </TabsContent>
      </Tabs>
    </>
  );
}
