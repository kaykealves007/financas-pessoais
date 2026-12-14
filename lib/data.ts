import { cache } from "react";
import { createClient, type DB } from "./supabase/server";
import { invoiceMonth, occurrences } from "./finance";
import { addDays, addMonths, daysInMonth, monthStart, parts, today, ymd } from "./format";
import type { Account, Card, Category, Recurrence } from "./types";

// Contas, cartões e categorias são lidos uma vez por requisição (layout e página compartilham)
const accountsOnce = cache(async (includeArchived: boolean) => {
  const supabase = await createClient();
  let q = supabase.from("account_balances").select("*").order("name");
  if (!includeArchived) q = q.eq("archived", false);
  const { data } = await q;
  return (data ?? []).map((a) => ({ ...a, balance: Number(a.balance) })) as Account[];
});

export async function getAccounts(_supabase: DB, includeArchived = false) {
  return accountsOnce(includeArchived);
}

const cardsOnce = cache(async (includeArchived: boolean) => {
  const supabase = await createClient();
  let q = supabase.from("cards").select("*").order("name");
  if (!includeArchived) q = q.eq("archived", false);
  const { data } = await q;
  return (data ?? []) as Card[];
});

export async function getCards(_supabase: DB, includeArchived = false) {
  return cardsOnce(includeArchived);
}

const categoriesOnce = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("*").order("name");
  return (data ?? []) as Category[];
});

export async function getCategories(_supabase: DB) {
  return categoriesOnce();
}

export async function getCardUsage(supabase: DB) {
  const { data } = await supabase.from("card_usage").select("*");
  return new Map((data ?? []).map((r) => [r.card_id as string, Number(r.used)]));
}

/**
 * Gera os lançamentos das recorrências ativas até o fim do próximo mês.
 * Idempotente: usa generated_until + unique(recurrence_id, date).
 */
export const syncRecurrences = cache(async (supabase: DB) => syncRecurrencesNow(supabase));

async function syncRecurrencesNow(supabase: DB) {
  const [y, m] = parts(addMonths(monthStart(today()), 1));
  const until = ymd(y, m, daysInMonth(y, m));

  const { data: recs } = await supabase
    .from("recurrences")
    .select("*, cards(closing_day, due_day)")
    .eq("active", true)
    .or(`generated_until.is.null,generated_until.lt.${until}`);
  if (!recs?.length) return;

  const rows: Record<string, unknown>[] = [];
  const done: string[] = [];
  for (const raw of recs) {
    const r = raw as Recurrence & { cards: { closing_day: number; due_day: number } | null };
    const from = r.generated_until ? addDays(r.generated_until, 1) : r.start_date;
    for (const date of occurrences(r, from, until)) {
      rows.push({
        description: r.description,
        amount: r.amount,
        kind: r.kind,
        date,
        category_id: r.category_id,
        account_id: r.card_id ? null : r.account_id,
        card_id: r.card_id,
        invoice_month: r.card_id && r.cards ? invoiceMonth(date, r.cards.closing_day, r.cards.due_day) : null,
        paid: false, // pendente até pagar (no cartão: até pagar a fatura)
        recurrence_id: r.id,
      });
    }
    done.push(r.id);
  }

  if (rows.length) {
    await supabase.from("transactions").upsert(rows, { onConflict: "recurrence_id,date", ignoreDuplicates: true });
  }
  if (done.length) {
    await supabase.from("recurrences").update({ generated_until: until }).in("id", done);
  }
}

export function sourceName(
  t: { account_id: string | null; card_id: string | null; to_account_id?: string | null },
  accounts: { id: string; name: string }[],
  cards: { id: string; name: string }[],
) {
  if (t.card_id) return cards.find((c) => c.id === t.card_id)?.name ?? "Cartão";
  const from = accounts.find((a) => a.id === t.account_id)?.name ?? "Conta";
  if (t.to_account_id) return `${from} → ${accounts.find((a) => a.id === t.to_account_id)?.name ?? "Conta"}`;
  return from;
}

/** Últimas descrições usadas, para sugerir e preencher o formulário */
export async function getRecent(supabase: DB) {
  const { data } = await supabase
    .from("transactions")
    .select("description, amount, kind, category_id, account_id, card_id, installment_total")
    .in("kind", ["receita", "despesa"])
    .order("created_at", { ascending: false })
    .limit(300);
  const seen = new Set<string>();
  const out: import("@/components/TxForm").Recent[] = [];
  for (const r of data ?? []) {
    const k = String(r.description).toLowerCase();
    if (seen.has(k) || r.installment_total) continue;
    seen.add(k);
    out.push({ description: r.description, amount: Number(r.amount), kind: r.kind, category_id: r.category_id, account_id: r.account_id, card_id: r.card_id });
    if (out.length >= 40) break;
  }
  return out;
}
