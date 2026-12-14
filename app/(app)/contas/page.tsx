import Link from "next/link";
import { Archive, ArchiveRestore, ChevronRight, CreditCard, Landmark } from "lucide-react";
import { adjustBalance, archiveAccount, archiveCard, createAccount, createCard, toggleInTotal } from "@/app/actions";
import { AddPanel, ColorSelect, Empty, Field, Money, PageHeader, Section } from "@/components/kit";
import { getAccounts, getCardUsage, getCards } from "@/lib/data";
import { invoiceDueDate, invoiceMonth } from "@/lib/finance";
import { brl, dateLabel, today } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { ACCOUNT_TYPES, CARD_BRANDS } from "@/lib/types";
import { Icon, IconPicker } from "@/components/Icon";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Contas e cartões" };

export default async function Contas() {
  const { supabase } = await requireUser();
  const [accounts, cards, usage] = await Promise.all([getAccounts(supabase, true), getCards(supabase, true), getCardUsage(supabase)]);
  const active = accounts.filter((a) => !a.archived);
  const archived = accounts.filter((a) => a.archived);
  const activeCards = cards.filter((c) => !c.archived);
  const t = today();

  const { data: invData } = activeCards.length
    ? await supabase.from("card_invoices").select("*").in("card_id", activeCards.map((c) => c.id))
    : { data: [] };

  return (
    <>
      <PageHeader title="Contas e cartões" subtitle={`Saldo consolidado ${brl(active.filter((a) => a.include_in_total).reduce((s, a) => s + a.balance, 0))}`} />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Section title="Contas">
            {active.length === 0 ? (
              <Empty>Nenhuma conta cadastrada.</Empty>
            ) : (
              <ul className="-mx-1 space-y-1">
                {active.map((a) => (
                  <li key={a.id}>
                    <details className="group rounded-xl px-1">
                      <summary className="flex cursor-pointer list-none items-center gap-3 py-2">
                        <span className="grid h-11 w-11 place-items-center rounded-[14px] text-white" style={{ background: a.color }}>
                          <Icon name={a.icon ?? (a.type === "carteira" ? "wallet" : a.type === "poupanca" ? "piggy-bank" : a.type === "investimento" ? "trending-up" : "landmark")} size={18} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{a.name}</p>
                          <p className="muted text-xs">{ACCOUNT_TYPES[a.type]}{!a.include_in_total && " · fora do saldo"}{a.demo && " · demo"}</p>
                        </div>
                        <Money v={a.balance} signed={a.balance < 0} className="text-[15px] font-bold" />
                        <ChevronRight size={16} className="muted transition group-open:rotate-90" />
                      </summary>
                      <div className="mb-3 flex flex-wrap items-end gap-2 rounded-2xl bg-mist p-3 dark:bg-white/5">
                        <form action={adjustBalance} className="flex flex-1 items-end gap-2">
                          <input type="hidden" name="id" value={a.id} />
                          <Field label="Corrigir saldo atual para" className="flex-1">
                            <input name="balance" inputMode="decimal" defaultValue={a.balance.toFixed(2).replace(".", ",")} className="input" />
                          </Field>
                          <SubmitButton className="btn-soft">Ajustar</SubmitButton>
                        </form>
                        <Link href={`/lancamentos?src=a:${a.id}`} className="btn-soft">Extrato</Link>
                        <form action={toggleInTotal}>
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="on" value={a.include_in_total ? "0" : "1"} />
                          <SubmitButton className="btn-soft">{a.include_in_total ? "Tirar do saldo" : "Somar no saldo"}</SubmitButton>
                        </form>
                        <form action={archiveAccount}>
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="archived" value="1" />
                          <SubmitButton className="btn-soft"><Archive size={14} /> Arquivar</SubmitButton>
                        </form>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
            {archived.length > 0 && (
              <details className="mt-3">
                <summary className="muted cursor-pointer text-xs">Arquivadas ({archived.length})</summary>
                <ul className="mt-2 space-y-1">
                  {archived.map((a) => (
                    <li key={a.id} className="flex items-center justify-between text-sm">
                      <span className="muted">{a.name} · <Money v={a.balance} /></span>
                      <form action={archiveAccount}>
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="archived" value="0" />
                        <SubmitButton className="btn-ghost"><ArchiveRestore size={14} /> Reativar</SubmitButton>
                      </form>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </Section>

          <AddPanel label="Nova conta">
            <form action={createAccount} className="grid grid-cols-2 gap-3">
              <Field label="Nome" className="col-span-2"><input name="name" className="input" placeholder="Ex.: Nubank, Itaú" required /></Field>
              <Field label="Tipo">
                <select name="type" className="input">
                  {Object.entries(ACCOUNT_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </Field>
              <Field label="Saldo atual (R$)"><input name="initial_balance" inputMode="decimal" className="input" placeholder="0,00" /></Field>
              <div className="col-span-2"><span className="label">Ícone</span><IconPicker defaultValue="landmark" /></div>
              <label className="col-span-2 flex items-center gap-2 text-sm">
                <input type="checkbox" name="include_in_total" defaultChecked className="h-4 w-4 accent-emerald-600" />
                Somar no saldo consolidado
              </label>
              <div className="col-span-2"><span className="label">Cor</span><ColorSelect /></div>
              <SubmitButton className="btn col-span-2">Adicionar conta</SubmitButton>
            </form>
          </AddPanel>
        </div>

        <div className="space-y-4">
          <Section title="Cartões de crédito">
            {activeCards.length === 0 ? (
              <Empty>Nenhum cartão cadastrado.</Empty>
            ) : (
              <ul className="space-y-4">
                {activeCards.map((c) => {
                  const used = usage.get(c.id) ?? 0;
                  const open = invoiceMonth(t, c.closing_day, c.due_day);
                  const inv = (invData ?? []).find((i) => i.card_id === c.id && i.invoice_month === open);
                  const openValue = Number(inv?.total ?? 0) - Number(inv?.paid ?? 0);
                  return (
                    <li key={c.id} className="relative overflow-hidden rounded-[26px] p-5 text-white" style={{ background: c.color }}>
                      <span aria-hidden="true" className="pointer-events-none absolute -right-10 -bottom-16 h-44 w-44 rounded-full bg-white/10" />
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="flex items-center gap-2 font-semibold"><CreditCard size={16} /> {c.name}</p>
                          <p className="text-xs opacity-80">{c.brand ? `${c.brand} · ` : ""}Fecha dia {c.closing_day} · vence dia {c.due_day}</p>
                        </div>
                        <form action={archiveCard}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="archived" value="1" />
                          <SubmitButton className="rounded-lg p-1 opacity-70 hover:bg-white/10 hover:opacity-100" title="Arquivar cartão"><Archive size={14} /></SubmitButton>
                        </form>
                      </div>
                      <div className="mt-4 flex items-end justify-between">
                        <div>
                          <p className="text-xs opacity-80">Fatura atual · vence {dateLabel(invoiceDueDate(open, c.due_day))}</p>
                          <Money v={openValue} className="text-[28px] font-extrabold" />
                        </div>
                        <Link href={`/contas/cartao/${c.id}?f=${open.slice(0, 7)}`} className="relative rounded-full bg-white/20 px-4 py-2 text-xs font-bold hover:bg-white/30">
                          Ver fatura
                        </Link>
                      </div>
                      {Number(c.credit_limit) > 0 && (
                        <div className="mt-3">
                          <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
                            <div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, (used / Number(c.credit_limit)) * 100)}%` }} />
                          </div>
                          <p className="mt-1 text-[11px] opacity-80">
                            Usado <Money v={used} /> · Disponível <Money v={Number(c.credit_limit) - used} /> de <Money v={Number(c.credit_limit)} />
                          </p>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          <AddPanel label="Novo cartão">
            <form action={createCard} className="grid grid-cols-2 gap-3">
              <Field label="Nome" className="col-span-2"><input name="name" className="input" placeholder="Ex.: Nubank Ultravioleta" required /></Field>
              <Field label="Limite (R$)"><input name="credit_limit" inputMode="decimal" className="input" placeholder="0,00" /></Field>
              <Field label="Bandeira">
                <select name="brand" className="input">
                  <option value="">—</option>
                  {CARD_BRANDS.map((b) => <option key={b}>{b}</option>)}
                </select>
              </Field>
              <Field label="Conta de pagamento">
                <select name="pay_account_id" className="input">
                  <option value="">—</option>
                  {active.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Field>
              <Field label="Dia do fechamento"><input name="closing_day" type="number" min={1} max={31} className="input" required /></Field>
              <Field label="Dia do vencimento"><input name="due_day" type="number" min={1} max={31} className="input" required /></Field>
              <div className="col-span-2"><span className="label">Cor</span><ColorSelect defaultValue="#0e1116" /></div>
              <SubmitButton className="btn col-span-2">Adicionar cartão</SubmitButton>
            </form>
          </AddPanel>
        </div>
      </div>
      <p className="muted mt-4 text-xs">
        Dica: o progresso do limite considera todas as compras parceladas ainda não pagas.
      </p>
    </>
  );
}
