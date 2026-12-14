import Link from "next/link";
import { Pause, Pencil, Play, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { createRecurrence, deleteRecurrence, toggleRecurrence } from "@/app/actions";
import { AddPanel, Dot, Empty, Field, Money, PageHeader, Section } from "@/components/kit";
import { getAccounts, getCards, getCategories, sourceName } from "@/lib/data";
import { brl, dateLabel, today } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { FREQ_LABEL, type Recurrence } from "@/lib/types";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Recorrências" };

function monthlyEquivalent(r: Recurrence) {
  const v = Number(r.amount);
  return r.frequency === "semanal" ? (v * 52) / 12 : r.frequency === "anual" ? v / 12 : v;
}

export default async function Recorrencias() {
  const { supabase } = await requireUser();
  const [accounts, cards, categories, { data }] = await Promise.all([
    getAccounts(supabase),
    getCards(supabase),
    getCategories(supabase),
    supabase.from("recurrences").select("*").order("kind").order("description"),
  ]);
  const recs = (data ?? []) as Recurrence[];
  const active = recs.filter((r) => r.active);
  const fixedIn = active.filter((r) => r.kind === "receita").reduce((s, r) => s + monthlyEquivalent(r), 0);
  const fixedOut = active.filter((r) => r.kind === "despesa").reduce((s, r) => s + monthlyEquivalent(r), 0);

  return (
    <>
      <PageHeader title="Recorrências" subtitle="Salário, aluguel, assinaturas e contas fixas" />

      <div className="mb-4 grid grid-cols-3 gap-2">
        <div className="card !p-3"><p className="muted text-[11px]">Receitas fixas/mês</p><Money v={fixedIn} className="pos text-sm font-semibold" /></div>
        <div className="card !p-3"><p className="muted text-[11px]">Despesas fixas/mês</p><Money v={fixedOut} className="neg text-sm font-semibold" /></div>
        <div className="card !p-3"><p className="muted text-[11px]">Sobra fixa</p><Money v={fixedIn - fixedOut} signed className="text-sm font-semibold" /></div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
        <Section title={`Cadastradas (${recs.length})`}>
          {recs.length === 0 ? (
            <Empty>Cadastre o que se repete e o sistema lança sozinho todo mês, como pendente.</Empty>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {recs.map((r) => {
                const cat = categories.find((c) => c.id === r.category_id);
                return (
                  <li key={r.id} className={`flex items-center gap-3 py-2.5 ${r.active ? "" : "opacity-50"}`}>
                    <Dot color={cat?.color ?? "#94a3b8"} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{r.description}</p>
                      <p className="muted truncate text-xs">
                        {FREQ_LABEL[r.frequency]}
                        {r.frequency === "mensal" && ` · dia ${r.day}`} · {sourceName(r, accounts, cards)}
                        {r.end_date && ` · até ${dateLabel(r.end_date, true)}`}
                      </p>
                    </div>
                    <Money v={r.kind === "receita" ? Number(r.amount) : -Number(r.amount)} signed className="text-sm font-medium" />
                    <Link href={`/recorrencias/${r.id}`} className="btn-ghost" aria-label="Editar"><Pencil size={14} /></Link>
                    <form action={toggleRecurrence}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="active" value={r.active ? "0" : "1"} />
                      <SubmitButton className="btn-ghost" title={r.active ? "Pausar" : "Reativar"}>{r.active ? <Pause size={14} /> : <Play size={14} />}</SubmitButton>
                    </form>
                    <form action={deleteRecurrence}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="future" value="1" />
                      <ConfirmButton title="Excluir (remove também os lançamentos futuros pendentes)" confirm="Excluir?"><Trash2 size={14} /></ConfirmButton>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="muted mt-3 text-xs">
            Os lançamentos são gerados até o fim do próximo mês. Ao excluir, os futuros ainda pendentes também são removidos.
            Equivalente mensal total: {brl(fixedIn - fixedOut)}.
          </p>
        </Section>

        <AddPanel label="Nova recorrência">
          <form action={createRecurrence} className="grid grid-cols-2 gap-3">
            <Field label="Descrição" className="col-span-2"><input name="description" className="input" placeholder="Ex.: Aluguel, Netflix, Salário" required /></Field>
            <Field label="Tipo">
              <select name="kind" className="input"><option value="despesa">Despesa</option><option value="receita">Receita</option></select>
            </Field>
            <Field label="Valor (R$)"><input name="amount" inputMode="decimal" className="input" required /></Field>
            <Field label="Categoria" className="col-span-2">
              <select name="category_id" className="input">
                <option value="">Sem categoria</option>
                <optgroup label="Despesas">{categories.filter((c) => c.kind === "despesa").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
                <optgroup label="Receitas">{categories.filter((c) => c.kind === "receita").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
              </select>
            </Field>
            <Field label="Conta ou cartão" className="col-span-2">
              <select name="source" className="input" required>
                <optgroup label="Contas">{accounts.map((a) => <option key={a.id} value={`a:${a.id}`}>{a.name}</option>)}</optgroup>
                {cards.length > 0 && <optgroup label="Cartões (só despesas)">{cards.map((c) => <option key={c.id} value={`c:${c.id}`}>💳 {c.name}</option>)}</optgroup>}
              </select>
            </Field>
            <Field label="Frequência">
              <select name="frequency" defaultValue="mensal" className="input">
                {Object.entries(FREQ_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field label="Dia do mês"><input name="day" type="number" min={1} max={31} placeholder="Ex.: 5" className="input" /></Field>
            <Field label="Começa em"><input name="start_date" type="date" defaultValue={today()} className="input" /></Field>
            <Field label="Termina em (opcional)"><input name="end_date" type="date" className="input" /></Field>
            <SubmitButton className="btn col-span-2">Salvar recorrência</SubmitButton>
          </form>
        </AddPanel>
      </div>
    </>
  );
}
