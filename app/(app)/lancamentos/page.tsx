import Link from "next/link";
import { CreditCard, Download, Repeat, Search, SlidersHorizontal } from "lucide-react";
import { PrintButton } from "@/components/PrintButton";
import { togglePaid } from "@/app/actions";
import { TxForm } from "@/components/TxForm";
import { AddPanel, Avatar, Empty, Money, MonthNav, PageHeader, compact } from "@/components/kit";
import { getAccounts, getCards, getCategories, getRecent, sourceName, syncRecurrences } from "@/lib/data";
import { expenseOf, incomeOf, isRefund } from "@/lib/finance";
import { dateLabel, monthEnd, monthFromParam, today } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import type { Tx } from "@/lib/types";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Lançamentos" };

const LIMIT = 800; // por tela; além disso, use filtros ou o CSV

type SP = Promise<Record<string, string | undefined>>;

export default async function Lancamentos({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { supabase } = await requireUser();
  await syncRecurrences(supabase);
  const month = monthFromParam(sp.m);

  const de = /^\d{4}-\d{2}-\d{2}$/.test(sp.de ?? "") ? sp.de! : month;
  const ate = /^\d{4}-\d{2}-\d{2}$/.test(sp.ate ?? "") ? sp.ate! : monthEnd(month);
  const custom = !!(sp.de || sp.ate);

  let q = supabase
    .from("transactions")
    .select("*")
    .gte("date", de)
    .lte("date", ate)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (sp.q) {
    const term = sp.q.replace(/[,()*%]/g, " ").trim();
    const tag = term.toLowerCase().replace(/^#/, "");
    if (term) q = q.or(`description.ilike.*${term}*,tags.cs.{${tag}}`);
  }
  if (sp.cat) q = q.eq("category_id", sp.cat);
  if (sp.src?.startsWith("a:")) q = q.or(`account_id.eq.${sp.src.slice(2)},to_account_id.eq.${sp.src.slice(2)}`);
  if (sp.src?.startsWith("c:")) q = q.eq("card_id", sp.src.slice(2));
  if (sp.st === "pendente") q = q.eq("paid", false).is("card_id", null).in("kind", ["receita", "despesa"]);
  if (sp.st === "pago") q = q.eq("paid", true);
  if (sp.tipo === "receita" || sp.tipo === "despesa") q = q.eq("kind", sp.tipo);

  const [accounts, cards, categories, txRes, recent] = await Promise.all([
    getAccounts(supabase),
    getCards(supabase),
    getCategories(supabase),
    q,
    getRecent(supabase),
  ]);
  const txs = (txRes.data ?? []) as Tx[];

  const receitas = txs.reduce((s, t) => s + incomeOf(t), 0);
  const despesas = txs.reduce((s, t) => s + expenseOf(t), 0);
  const pendentes = txs.filter((t) => !t.paid && !t.card_id && (t.kind === "receita" || t.kind === "despesa")).length;

  const byDay = new Map<string, Tx[]>();
  for (const t of txs) byDay.set(t.date, [...(byDay.get(t.date) ?? []), t]);

  const keep: Record<string, string> = {};
  for (const k of ["q", "cat", "src", "st", "tipo", "de", "ate"]) if (sp[k]) keep[k] = sp[k]!;
  const backUrl = `/lancamentos?${new URLSearchParams({ ...keep, m: month.slice(0, 7) })}`;

  return (
    <>
      <PageHeader
        title="Lançamentos"
        subtitle={custom ? `${dateLabel(de, true)} a ${dateLabel(ate, true)}` : undefined}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {!custom && <MonthNav month={month} base="/lancamentos" extra={keep} />}
            <a href={`/lancamentos/exportar?${new URLSearchParams({ ...keep, m: month.slice(0, 7) })}`} className="btn-soft no-print"><Download size={14} /> CSV</a>
            <PrintButton />
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-4">
          <div className="up grid grid-cols-3 gap-2.5">
            <div className="card !p-3.5"><p className="muted text-xs">Entrou</p><p className="money n pos mt-0.5 whitespace-nowrap text-[15px] sm:text-[17px] font-extrabold">{compact(receitas)}</p></div>
            <div className="card !p-3.5"><p className="muted text-xs">Saiu</p><p className="money n neg mt-0.5 whitespace-nowrap text-[15px] sm:text-[17px] font-extrabold">{compact(despesas)}</p></div>
            <div className="card-dark !rounded-[22px] !p-3.5"><p className="text-xs text-[#a7b0be]">Sobrou</p><p className={`money n mt-0.5 whitespace-nowrap text-[15px] sm:text-[17px] font-extrabold ${receitas - despesas >= 0 ? "text-emerald-400" : "text-rose-300"}`}>{compact(receitas - despesas)}</p></div>
          </div>

          <form className="up space-y-3">
            <input type="hidden" name="m" value={month.slice(0, 7)} />
            {sp.tipo && <input type="hidden" name="tipo" value={sp.tipo} />}
            <label className="input flex items-center gap-2.5">
              <Search size={18} className="muted shrink-0" />
              <input name="q" defaultValue={sp.q} placeholder="Buscar mercado, uber, salário…" className="min-w-0 flex-1 bg-transparent outline-none" />
            </label>
            <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
              {[
                { label: "Todos", tipo: "", st: "" },
                { label: "Despesas", tipo: "despesa", st: "" },
                { label: "Receitas", tipo: "receita", st: "" },
                { label: `Pendentes${pendentes ? ` · ${pendentes}` : ""}`, tipo: "", st: "pendente" },
              ].map((f) => {
                const on = (sp.tipo ?? "") === f.tipo && (sp.st ?? "") === f.st;
                const q = new URLSearchParams({ m: month.slice(0, 7), ...(sp.q ? { q: sp.q } : {}), ...(sp.src ? { src: sp.src } : {}), ...(sp.cat ? { cat: sp.cat } : {}), ...(sp.de ? { de: sp.de } : {}), ...(sp.ate ? { ate: sp.ate } : {}), ...(f.tipo ? { tipo: f.tipo } : {}), ...(f.st ? { st: f.st } : {}) });
                return <Link key={f.label} href={`/lancamentos?${q}`} className={`chip ${on ? "chip-on" : ""}`}>{f.label}</Link>;
              })}
            </div>
            <details open={!!(sp.src || sp.cat || sp.de || sp.ate || sp.st === "pago")}>
              <summary className="btn-ghost cursor-pointer list-none !px-1"><SlidersHorizontal size={14} /> Mais filtros: período, conta, categoria, status</summary>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label className="block"><span className="label">De</span><input type="date" name="de" defaultValue={sp.de} className="input" /></label>
                <label className="block"><span className="label">Até</span><input type="date" name="ate" defaultValue={sp.ate} className="input" /></label>
                <label className="col-span-2 block"><span className="label">Status</span>
                  <select name="st" defaultValue={sp.st ?? ""} className="input">
                    <option value="">Todos</option><option value="pendente">Pendentes</option><option value="pago">Pagos</option>
                  </select>
                </label>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <select name="src" defaultValue={sp.src ?? ""} className="input">
                  <option value="">Todas as contas</option>
                  {accounts.map((a) => <option key={a.id} value={`a:${a.id}`}>{a.name}</option>)}
                  {cards.map((c) => <option key={c.id} value={`c:${c.id}`}>💳 {c.name}</option>)}
                </select>
                <select name="cat" defaultValue={sp.cat ?? ""} className="input">
                  <option value="">Todas as categorias</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <SubmitButton className="btn-dark">Filtrar</SubmitButton>
              </div>
            </details>
          </form>

          {txs.length >= LIMIT && (
            <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
              Mostrando os {LIMIT} mais recentes deste período. Use os filtros ou baixe o CSV para ver tudo.
            </p>
          )}
          {txs.length === 0 ? (
            <Empty>Nenhum lançamento com esse filtro.</Empty>
          ) : (
            [...byDay.entries()].map(([day, list], gi) => (
              <section key={day} className="up" style={{ animationDelay: `${Math.min(gi, 6) * 0.04}s` }}>
                <h2 className="muted mb-2 px-1 font-sans text-[13px] font-semibold tracking-normal">{day === today() ? "Hoje" : dateLabel(day)}</h2>
                <ul className="card !p-1.5">
                  {list.map((t) => {
                    const cat = categories.find((c) => c.id === t.category_id);
                    const color = t.kind === "transferencia" ? "#2563eb" : t.kind === "pagamento_fatura" ? "#0e1116" : cat?.color ?? "#64748b";
                    const signed = t.kind === "receita" || t.kind === "transferencia" ? Number(t.amount) : -Number(t.amount);
                    const href = `/lancamentos/${t.id}?back=${encodeURIComponent(backUrl)}`;
                    return (
                      <li key={t.id} className="flex items-center gap-3 rounded-2xl p-2.5 transition hover:bg-mist dark:hover:bg-white/5">
                        <Avatar text={t.description} color={color} icon={t.kind === "transferencia" ? "repeat" : t.kind === "pagamento_fatura" ? "credit-card" : cat?.icon} />
                        <Link href={href} className="min-w-0 flex-1">
                          <p className={`truncate text-[15px] font-semibold ${!t.paid ? "opacity-70" : ""}`}>
                            {t.description}
                            {t.installment_total && <span className="muted ml-1.5 text-xs font-medium">{t.installment_number}/{t.installment_total}</span>}
                            {isRefund(t) && <span className="ml-1.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">estorno</span>}
                          </p>
                          <p className="muted flex items-center gap-1 truncate text-xs">
                            {t.card_id && <CreditCard size={11} />}
                            {t.recurrence_id && <Repeat size={11} />}
                            {cat?.name ?? (t.kind === "transferencia" ? "Transferência" : t.kind === "pagamento_fatura" ? "Pagamento de fatura" : "Sem categoria")} · {sourceName(t, accounts, cards)}
                          </p>
                          {(t.tags?.length ?? 0) > 0 && (
                            <p className="mt-1 flex flex-wrap gap-1">
                              {t.tags!.map((g) => <span key={g} className="rounded-full bg-mist px-2 py-0.5 text-[11px] font-semibold text-sub dark:bg-white/10 dark:text-slate-300">#{g}</span>)}
                            </p>
                          )}
                        </Link>
                        <div className="flex flex-col items-end gap-1">
                          <Money v={signed} signed={t.kind === "receita"} className={`text-[15px] font-bold ${t.kind === "transferencia" ? "text-blue-700 dark:text-blue-400" : ""}`} />
                          {t.card_id && !t.paid && (t.kind === "despesa" || t.kind === "receita") && <span className="muted text-[11px]">na fatura</span>}
                          {!t.card_id && !t.paid && (t.kind === "receita" || t.kind === "despesa") && (
                            <form action={togglePaid}>
                              <input type="hidden" name="id" value={t.id} />
                              <input type="hidden" name="paid" value="1" />
                              <SubmitButton className="h-7 rounded-full bg-orange-100 px-2.5 text-xs font-bold text-orange-800 transition hover:bg-orange-200 dark:bg-orange-900/60 dark:text-orange-100">
                                {t.kind === "receita" ? "Recebi" : "Paguei"}
                              </SubmitButton>
                            </form>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </div>

        <div className="hidden lg:block">
          <div className="lg:sticky lg:top-6">
            <AddPanel label="Novo lançamento">
              <TxForm accounts={accounts} cards={cards} categories={categories} today={today()} recent={recent} />
            </AddPanel>
          </div>
        </div>
      </div>
    </>
  );
}
