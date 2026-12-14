import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Copy, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { deleteTransaction, duplicateTransaction, updateTransaction } from "@/app/actions";
import { Field, PageHeader } from "@/components/kit";
import { getAccounts, getCards, getCategories, sourceName } from "@/lib/data";
import { monthLabel } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import type { Tx } from "@/lib/types";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Editar lançamento" };

export default async function EditTx({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const back = sp.back?.startsWith("/") ? sp.back : "/lancamentos";
  const { supabase } = await requireUser();
  const [{ data }, accounts, cards, categories] = await Promise.all([
    supabase.from("transactions").select("*").eq("id", id).maybeSingle(),
    getAccounts(supabase, true),
    getCards(supabase, true),
    getCategories(supabase),
  ]);
  if (!data) notFound();
  const t = data as Tx;
  const cats = categories.filter((c) => c.kind === (t.kind === "receita" && !t.card_id ? "receita" : "despesa"));

  return (
    <div className="mx-auto max-w-lg">
      <Link href={back} className="btn-ghost mb-3 !px-0"><ArrowLeft size={14} /> Voltar</Link>
      <PageHeader
        title="Editar lançamento"
        subtitle={`${sourceName(t, accounts, cards)}${t.invoice_month ? ` · fatura de ${monthLabel(t.invoice_month)}` : ""}`}
      />

      <form action={updateTransaction} className="card grid grid-cols-2 gap-3">
        <input type="hidden" name="id" value={t.id} />
        <input type="hidden" name="back" value={back} />
        <Field label="Descrição" className="col-span-2">
          <input name="description" defaultValue={t.description} className="input" required />
        </Field>
        <Field label="Valor (R$)">
          <input name="amount" inputMode="decimal" defaultValue={String(t.amount).replace(".", ",")} className="input" required />
        </Field>
        <Field label="Data">
          <input name="date" type="date" defaultValue={t.date} className="input" required />
        </Field>
        {t.kind !== "transferencia" && t.kind !== "pagamento_fatura" && (
          <Field label="Categoria" className="col-span-2">
            <select name="category_id" defaultValue={t.category_id ?? ""} className="input">
              <option value="">Sem categoria</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        )}
        {(t.kind === "receita" || t.kind === "despesa") && !t.installment_group && (
          <Field label={t.kind === "receita" ? "Entrou em" : "Pago com"} className="col-span-2">
            <select name="source" defaultValue={t.card_id ? `c:${t.card_id}` : `a:${t.account_id}`} className="input">
              <optgroup label="Contas">
                {accounts.filter((a) => !a.archived || a.id === t.account_id).map((a) => <option key={a.id} value={`a:${a.id}`}>{a.name}</option>)}
              </optgroup>
              {(t.kind === "despesa" || t.kind === "receita") && (
                <optgroup label={t.kind === "receita" ? "Estorno no cartão" : "Cartões de crédito"}>
                  {cards.filter((c) => !c.archived || c.id === t.card_id).map((c) => <option key={c.id} value={`c:${c.id}`}>💳 {c.name}</option>)}
                </optgroup>
              )}
            </select>
          </Field>
        )}
        <Field label="Tags" className="col-span-2">
          <input name="tags" defaultValue={(t.tags ?? []).join(", ")} className="input" placeholder="viagem, trabalho" />
        </Field>
        <Field label="Observação" className="col-span-2">
          <input name="notes" defaultValue={t.notes ?? ""} className="input" />
        </Field>
        {(t.recurrence_id || t.installment_group) && (
          <fieldset className="col-span-2 rounded-2xl bg-mist p-3 dark:bg-white/5">
            <legend className="sr-only">Aplicar a alteração em</legend>
            <p className="label">{t.recurrence_id ? "Lançamento que se repete" : `Parcela ${t.installment_number} de ${t.installment_total}`}: aplicar em</p>
            <div className="seg mt-1 grid-cols-2">
              <label className="cursor-pointer has-[:checked]:bg-white has-[:checked]:text-ink has-[:checked]:shadow-sm dark:has-[:checked]:bg-[#232b36] dark:has-[:checked]:text-white"><input type="radio" name="scope" value="one" defaultChecked className="sr-only" />Só esta</label>
              <label className="cursor-pointer has-[:checked]:bg-white has-[:checked]:text-ink has-[:checked]:shadow-sm dark:has-[:checked]:bg-[#232b36] dark:has-[:checked]:text-white"><input type="radio" name="scope" value="next" className="sr-only" />Esta e as próximas</label>
            </div>
          </fieldset>
        )}
        {!t.card_id && (
          <label className="col-span-2 flex items-center gap-2 text-sm">
            <input type="checkbox" name="paid" defaultChecked={t.paid} className="h-4 w-4 accent-emerald-600" />
            {t.kind === "receita" ? "Recebido" : "Pago"}
          </label>
        )}
        <SubmitButton className="btn col-span-2">Salvar alterações</SubmitButton>
      </form>

      <div className="mt-4 flex flex-wrap gap-2">
        {t.kind !== "pagamento_fatura" && (
          <form action={duplicateTransaction}>
            <input type="hidden" name="id" value={t.id} />
            <input type="hidden" name="back" value={back} />
            <SubmitButton className="btn-soft"><Copy size={14} /> Duplicar para hoje</SubmitButton>
          </form>
        )}
        <form action={deleteTransaction}>
          <input type="hidden" name="id" value={t.id} />
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="scope" value="one" />
          <ConfirmButton className="btn-soft !text-rose-600"><Trash2 size={14} /> Excluir {t.recurrence_id || t.installment_group ? "só esta" : "lançamento"}</ConfirmButton>
        </form>
        {(t.recurrence_id || t.installment_group) && (
          <form action={deleteTransaction}>
            <input type="hidden" name="id" value={t.id} />
            <input type="hidden" name="back" value={back} />
            <input type="hidden" name="scope" value="next" />
            <ConfirmButton className="btn-soft !text-rose-600" confirm="Excluir as próximas?"><Trash2 size={14} /> Esta e as próximas</ConfirmButton>
          </form>
        )}
        {t.installment_group && (
          <form action={deleteTransaction}>
            <input type="hidden" name="id" value={t.id} />
            <input type="hidden" name="back" value={back} />
            <input type="hidden" name="scope" value="all" />
            <ConfirmButton className="btn-soft !text-rose-600" confirm={`Excluir as ${t.installment_total}?`}><Trash2 size={14} /> Todas as {t.installment_total} parcelas</ConfirmButton>
          </form>
        )}
      </div>
    </div>
  );
}
