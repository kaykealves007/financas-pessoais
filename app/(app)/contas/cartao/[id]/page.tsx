import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { payInvoice } from "@/app/actions";
import { Avatar, Empty, Field, Money, PageHeader, Ring, Section, compact } from "@/components/kit";
import { getCardUsage } from "@/lib/data";
import { getAccounts, getCategories } from "@/lib/data";
import { invoiceDueDate, invoiceMonth } from "@/lib/finance";
import { addMonths, dateLabel, monthFromParam, monthLabel, today } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import type { Card, Tx } from "@/lib/types";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Fatura" };

export default async function Fatura({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase } = await requireUser();

  const { data: cardData } = await supabase.from("cards").select("*").eq("id", id).maybeSingle();
  if (!cardData) notFound();
  const card = cardData as Card;
  const t = today();
  const month = sp.f ? monthFromParam(sp.f) : invoiceMonth(t, card.closing_day, card.due_day);

  const [{ data }, accounts, categories, usage] = await Promise.all([
    supabase.from("transactions").select("*").eq("card_id", id).eq("invoice_month", month).order("date", { ascending: false }),
    getAccounts(supabase),
    getCategories(supabase),
    getCardUsage(supabase),
  ]);
  const used = usage.get(card.id) ?? 0;
  const items = (data ?? []) as Tx[];
  const purchases = items.filter((i) => i.kind === "despesa" || i.kind === "receita");
  const payments = items.filter((i) => i.kind === "pagamento_fatura");
  const total = purchases.reduce((s, i) => s + (i.kind === "receita" ? -Number(i.amount) : Number(i.amount)), 0);
  const paid = payments.reduce((s, i) => s + Number(i.amount), 0);
  const due = invoiceDueDate(month, card.due_day);
  const remaining = Math.max(0, total - paid);
  const status = remaining <= 0.009 && total > 0 ? "Paga" : due < t ? "Vencida" : month === invoiceMonth(t, card.closing_day, card.due_day) ? "Aberta" : due > t ? "Futura" : "Fechada";

  const nav = (m: string) => `/contas/cartao/${id}?f=${m.slice(0, 7)}`;

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/contas" className="btn-ghost mb-3 !px-0"><ArrowLeft size={14} /> Contas</Link>
      <PageHeader
        title={card.name}
        subtitle={`Fatura de ${monthLabel(month)}`}
        action={
          <div className="flex gap-1">
            <Link href={nav(addMonths(month, -1))} className="btn-soft !px-2" aria-label="Fatura anterior"><ChevronLeft size={16} /></Link>
            <Link href={nav(addMonths(month, 1))} className="btn-soft !px-2" aria-label="Próxima fatura"><ChevronRight size={16} /></Link>
          </div>
        }
      />

      <div className="up relative mb-4 overflow-hidden rounded-[26px] p-5 text-white" style={{ background: card.color }}>
        <span aria-hidden="true" className="absolute -right-10 -bottom-16 h-44 w-44 rounded-full bg-white/10" />
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs opacity-80">Total da fatura</p>
            <Money v={total} className="text-[32px] font-extrabold" />
          </div>
          <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold">{status}</span>
        </div>
        <p className="mt-2 text-xs opacity-80">
          Vence {dateLabel(due, true)} {paid > 0 && <>· Pago <Money v={paid} /> · Restante <Money v={remaining} /></>}
        </p>
      </div>

      {Number(card.credit_limit) > 0 && (
        <section className="card up mb-4 flex items-center gap-5 p-5">
          <Ring value={used} max={Number(card.credit_limit)} color="#10b981" label="do limite" />
          <div className="space-y-2">
            <div><p className="muted text-xs">Usado</p><p className="money n text-lg font-extrabold">{compact(used)}</p></div>
            <div><p className="muted text-xs">Disponível</p><p className="money n pos text-lg font-extrabold">{compact(Number(card.credit_limit) - used)}</p></div>
          </div>
        </section>
      )}

      {remaining > 0 && (
        <Section title="Pagar fatura" className="mb-4">
          <form action={payInvoice} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <input type="hidden" name="card_id" value={card.id} />
            <input type="hidden" name="card_name" value={card.name} />
            <input type="hidden" name="invoice_month" value={month} />
            <Field label="Valor"><input name="amount" inputMode="decimal" defaultValue={remaining.toFixed(2).replace(".", ",")} className="input" /></Field>
            <Field label="Data"><input name="date" type="date" defaultValue={t} className="input" /></Field>
            <Field label="Conta" className="col-span-2 sm:col-span-1">
              <select name="account_id" defaultValue={card.pay_account_id ?? accounts[0]?.id} className="input">
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>
            <div className="col-span-2 flex items-end sm:col-span-1"><SubmitButton className="btn-dark w-full">Pagar</SubmitButton></div>
          </form>
        </Section>
      )}

      <Section title={`Compras (${purchases.length})`}>
        {purchases.length === 0 ? (
          <Empty>Nenhuma compra nesta fatura.</Empty>
        ) : (
          <ul>
            {purchases.map((i) => {
              const cat = categories.find((c) => c.id === i.category_id);
              return (
                <li key={i.id}>
                  <Link href={`/lancamentos/${i.id}?back=${encodeURIComponent(nav(month))}`} className="flex items-center gap-3 py-2.5">
                    <Avatar text={i.description} color={cat?.color ?? "#64748b"} icon={cat?.icon} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {i.description}
                        {i.installment_total && <span className="muted ml-1 text-xs">{i.installment_number}/{i.installment_total}</span>}
                      </p>
                      <p className="muted text-xs">{i.kind === "receita" ? "Estorno · " : ""}{dateLabel(i.date)} · {cat?.name ?? "Sem categoria"}</p>
                    </div>
                    <Money v={i.kind === "receita" ? -Number(i.amount) : Number(i.amount)} signed={i.kind === "receita"} className="text-[15px] font-bold" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {payments.length > 0 && (
          <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
            <p className="muted mb-1 text-xs font-medium">Pagamentos</p>
            {payments.map((p) => (
              <Link key={p.id} href={`/lancamentos/${p.id}?back=${encodeURIComponent(nav(month))}`} className="flex justify-between py-1 text-sm">
                <span>{dateLabel(p.date)}</span>
                <Money v={Number(p.amount)} className="pos" />
              </Link>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}
