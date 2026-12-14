import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { updateRecurrence } from "@/app/actions";
import { Field, PageHeader } from "@/components/kit";
import { getAccounts, getCards, getCategories } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";
import { FREQ_LABEL, type Recurrence } from "@/lib/types";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Editar recorrência" };

export default async function EditRecurrence({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const [{ data }, accounts, cards, categories] = await Promise.all([
    supabase.from("recurrences").select("*").eq("id", id).maybeSingle(),
    getAccounts(supabase),
    getCards(supabase),
    getCategories(supabase),
  ]);
  if (!data) notFound();
  const r = data as Recurrence;

  return (
    <div className="mx-auto max-w-lg">
      <Link href="/recorrencias" className="btn-ghost mb-3 !px-0"><ArrowLeft size={14} /> Recorrências</Link>
      <PageHeader title="Editar recorrência" />
      <form action={updateRecurrence} className="card grid grid-cols-2 gap-3">
        <input type="hidden" name="id" value={r.id} />
        <Field label="Descrição" className="col-span-2"><input name="description" defaultValue={r.description} className="input" required /></Field>
        <Field label="Tipo">
          <select name="kind" defaultValue={r.kind} className="input"><option value="despesa">Despesa</option><option value="receita">Receita</option></select>
        </Field>
        <Field label="Valor (R$)"><input name="amount" inputMode="decimal" defaultValue={String(r.amount).replace(".", ",")} className="input" required /></Field>
        <Field label="Categoria" className="col-span-2">
          <select name="category_id" defaultValue={r.category_id ?? ""} className="input">
            <option value="">Sem categoria</option>
            <optgroup label="Despesas">{categories.filter((c) => c.kind === "despesa").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
            <optgroup label="Receitas">{categories.filter((c) => c.kind === "receita").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
          </select>
        </Field>
        <Field label="Conta ou cartão" className="col-span-2">
          <select name="source" defaultValue={r.card_id ? `c:${r.card_id}` : `a:${r.account_id}`} className="input">
            <optgroup label="Contas">{accounts.map((a) => <option key={a.id} value={`a:${a.id}`}>{a.name}</option>)}</optgroup>
            {cards.length > 0 && <optgroup label="Cartões">{cards.map((c) => <option key={c.id} value={`c:${c.id}`}>💳 {c.name}</option>)}</optgroup>}
          </select>
        </Field>
        <Field label="Frequência">
          <select name="frequency" defaultValue={r.frequency} className="input">
            {Object.entries(FREQ_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Dia do mês"><input name="day" type="number" min={1} max={31} defaultValue={r.day} className="input" /></Field>
        <Field label="Começa em"><input name="start_date" type="date" defaultValue={r.start_date} className="input" /></Field>
        <Field label="Termina em"><input name="end_date" type="date" defaultValue={r.end_date ?? ""} className="input" /></Field>
        <label className="col-span-2 flex items-start gap-2 text-sm">
          <input type="checkbox" name="apply" defaultChecked className="mt-0.5 h-4 w-4 accent-emerald-600" />
          Atualizar também os lançamentos futuros que ainda não foram pagos
        </label>
        <SubmitButton className="btn col-span-2">Salvar</SubmitButton>
      </form>
    </div>
  );
}
