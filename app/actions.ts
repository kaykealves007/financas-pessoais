"use server";

import { authErrorMessage } from "@/lib/authErrors";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { createClient, requireUser } from "@/lib/supabase/server";
import { invoiceMonth, splitInstallments } from "@/lib/finance";
import { addDays, addMonths, int, parseDecimal, parseMoney, str, today } from "@/lib/format";
import type { Kind } from "@/lib/types";

function done() {
  revalidatePath("/", "layout");
}

function money(fd: FormData, key: string, allowZero = false) {
  const v = parseMoney(fd.get(key));
  if (!Number.isFinite(v) || v < 0 || (!allowZero && v === 0)) throw new Error("Informe um valor válido.");
  return v;
}

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** "casa, Mercado ,  viagem" -> ["casa","mercado","viagem"] */
function tagsOf(fd: FormData) {
  return [...new Set(String(fd.get("tags") ?? "").split(",").map((t) => t.trim().toLowerCase().replace(/^#/, "")).filter(Boolean))].slice(0, 10);
}

/* ------------------------------ Autenticação ------------------------------ */

export async function signIn(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(fd.get("email")),
    password: String(fd.get("password")),
  });
  if (error) redirect(`/login?erro=${encodeURIComponent(authErrorMessage(error))}`);
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") redirect("/login/mfa");
  redirect("/");
}

export async function signUp(fd: FormData) {
  const supabase = await createClient();
  const origin = (await headers()).get("origin") ?? "";
  const { data, error } = await supabase.auth.signUp({
    email: String(fd.get("email")),
    password: String(fd.get("password")),
    options: { emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) {
    // E-mail já cadastrado: leva para a tela de entrar em vez de ficar no cadastro
    const modo = error.code === "user_already_exists" ? "" : "modo=cadastro&";
    redirect(`/login?${modo}erro=${encodeURIComponent(authErrorMessage(error))}`);
  }
  if (!data.session)
    redirect(`/login?aviso=${encodeURIComponent("Conta criada! Confirme pelo link enviado ao seu e-mail.")}`);
  redirect("/");
}

/** Entrar com Google: o Supabase devolve o endereço de login do Google */
export async function signInWithGoogle() {
  const supabase = await createClient();
  const origin = (await headers()).get("origin") ?? "";
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback`, queryParams: { prompt: "select_account" } },
  });
  if (error || !data?.url) redirect(`/login?erro=${encodeURIComponent("Não foi possível entrar com o Google agora.")}`);
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/* ------------------------------ Lançamentos ------------------------------- */

/** Retorna { error } em vez de lançar, para o formulário mostrar a mensagem */
export async function createTransaction(fd: FormData): Promise<{ error?: string }> {
  try {
    await insertTransaction(fd);
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erro ao salvar." };
  }
}

async function insertTransaction(fd: FormData) {
  const { supabase } = await requireUser();
  const kind = (str(fd, "kind") ?? "despesa") as Kind;
  const amount = money(fd, "amount");
  const date = str(fd, "date") ?? today();
  const notes = str(fd, "notes");

  if (kind === "transferencia") {
    const from = str(fd, "account_id");
    const to = str(fd, "to_account_id");
    if (!from || !to || from === to) throw new Error("Escolha duas contas diferentes.");
    check(
      (await supabase.from("transactions").insert({
        kind, amount, date, notes, account_id: from, to_account_id: to, tags: tagsOf(fd),
        description: str(fd, "description") ?? "Transferência", paid: true,
      })).error,
    );
    return done();
  }

  const description = str(fd, "description");
  if (!description) throw new Error("Informe uma descrição.");
  const source = str(fd, "source") ?? "";
  const [type, sourceId] = source.split(":");
  if (!sourceId) throw new Error("Escolha a conta ou o cartão.");
  let n = Math.min(Math.max(int(fd, "installments", 1), 1), 72);
  const paid = fd.get("paid") === "on";
  const category_id = str(fd, "category_id");
  const tags = tagsOf(fd);

  let card: { closing_day: number; due_day: number } | null = null;
  if (type === "c") {
    const { data } = await supabase.from("cards").select("closing_day, due_day").eq("id", sourceId).single();
    if (!data) throw new Error("Cartão não encontrado.");
    card = data;
    if (kind === "receita") n = 1; // estorno/crédito no cartão: sempre à vista
  }

  const firstInvoice = card ? invoiceMonth(date, card.closing_day, card.due_day) : null;
  const group = n > 1 ? crypto.randomUUID() : null;

  // "Repetir todo mês": cria a recorrência; os próximos meses são gerados sozinhos
  let recurrence_id: string | null = null;
  if (fd.get("repeat") === "on" && n === 1) {
    const { data: rec, error } = await supabase
      .from("recurrences")
      .insert({
        description, amount, kind, category_id,
        account_id: card ? null : sourceId, card_id: card ? sourceId : null,
        frequency: "mensal", day: Number(date.slice(8, 10)), start_date: date, generated_until: date,
      })
      .select("id")
      .single();
    check(error);
    recurrence_id = rec!.id;
  }
  const rows = splitInstallments(amount, n).map((value, i) => ({
    description,
    amount: value,
    kind,
    date: addMonths(date, i),
    category_id,
    notes,
    account_id: card ? null : sourceId,
    card_id: card ? sourceId : null,
    invoice_month: firstInvoice ? addMonths(firstInvoice, i) : null,
    paid: card ? false : i === 0 ? paid : false,
    installment_group: group,
    installment_number: n > 1 ? i + 1 : null,
    installment_total: n > 1 ? n : null,
    recurrence_id,
    tags,
  }));
  check((await supabase.from("transactions").insert(rows)).error);
  done();
}

export async function updateTransaction(fd: FormData) {
  const { supabase } = await requireUser();
  const id = str(fd, "id")!;
  const { data: tx } = await supabase
    .from("transactions")
    .select("card_id, kind, date, installment_group, installment_number, recurrence_id")
    .eq("id", id)
    .single();
  if (!tx) throw new Error("Lançamento não encontrado.");
  const date = str(fd, "date") ?? today();
  const amount = money(fd, "amount");
  const shared = {
    description: str(fd, "description") ?? "Sem descrição",
    amount,
    category_id: str(fd, "category_id"),
    tags: tagsOf(fd),
  };
  const patch: Record<string, unknown> = { ...shared, date, notes: str(fd, "notes"), paid: fd.get("paid") === "on" };

  // Troca de conta/cartão (só para lançamentos à vista de receita/despesa)
  let cardId = tx.card_id ?? null;
  const source = str(fd, "source");
  if (source && (tx.kind === "receita" || tx.kind === "despesa") && !tx.installment_group) {
    const [type, sid] = source.split(":");
    if (type === "c") {
      cardId = sid;
      Object.assign(patch, { card_id: sid, account_id: null });
    } else if (type === "a") {
      cardId = null;
      Object.assign(patch, { account_id: sid, card_id: null, invoice_month: null });
    }
  }
  if (cardId) {
    const { data: card } = await supabase.from("cards").select("closing_day, due_day").eq("id", cardId).single();
    if (card && !tx.installment_group) patch.invoice_month = invoiceMonth(date, card.closing_day, card.due_day);
  }
  if (tx.kind === "transferencia" || tx.kind === "pagamento_fatura") delete patch.category_id;
  check((await supabase.from("transactions").update(patch).eq("id", id)).error);

  // "Esta e as próximas"
  if (fd.get("scope") === "next") {
    if (tx.recurrence_id) {
      await supabase.from("transactions").update(shared).eq("recurrence_id", tx.recurrence_id).gt("date", tx.date);
      await supabase.from("recurrences").update({ description: shared.description, amount, category_id: shared.category_id }).eq("id", tx.recurrence_id);
    } else if (tx.installment_group) {
      await supabase.from("transactions").update(shared).eq("installment_group", tx.installment_group).gt("installment_number", tx.installment_number);
    }
  }
  done();
  redirect(str(fd, "back") ?? "/lancamentos");
}

export async function togglePaid(fd: FormData) {
  const { supabase } = await requireUser();
  check(
    (await supabase.from("transactions").update({ paid: fd.get("paid") === "1" }).eq("id", str(fd, "id")!)).error,
  );
  done();
}

export async function duplicateTransaction(fd: FormData) {
  const { supabase } = await requireUser();
  const { data: t } = await supabase.from("transactions").select("*").eq("id", str(fd, "id")!).single();
  if (!t) throw new Error("Lançamento não encontrado.");
  const date = today();
  let invoice_month: string | null = null;
  if (t.card_id) {
    const { data: card } = await supabase.from("cards").select("closing_day, due_day").eq("id", t.card_id).single();
    if (card) invoice_month = invoiceMonth(date, card.closing_day, card.due_day);
  }
  const { data: copy, error } = await supabase
    .from("transactions")
    .insert({
      description: t.description, amount: t.amount, kind: t.kind, date,
      account_id: t.account_id, to_account_id: t.to_account_id, card_id: t.card_id, invoice_month,
      category_id: t.category_id, notes: t.notes, tags: t.tags ?? [], paid: t.card_id ? false : t.paid,
    })
    .select("id")
    .single();
  check(error);
  done();
  redirect(`/lancamentos/${copy!.id}?back=${encodeURIComponent(str(fd, "back") ?? "/lancamentos")}`);
}

export async function deleteTransaction(fd: FormData) {
  const { supabase } = await requireUser();
  const id = str(fd, "id")!;
  const scope = str(fd, "scope") ?? "one"; // one | next | all
  const { data: tx } = await supabase.from("transactions").select("*").eq("id", id).single();
  if (!tx) throw new Error("Lançamento não encontrado.");

  // monta a lista do que sai, para a lixeira (Desfazer)
  let q = supabase.from("transactions").select("*");
  let recurrence: { id: string; end_date: string | null; active: boolean } | null = null;
  if (scope === "all" && tx.installment_group) q = q.eq("installment_group", tx.installment_group);
  else if (scope === "next" && tx.installment_group) q = q.eq("installment_group", tx.installment_group).gte("installment_number", tx.installment_number);
  else if (scope === "next" && tx.recurrence_id) {
    q = q.eq("recurrence_id", tx.recurrence_id).gte("date", tx.date);
    const { data: rec } = await supabase.from("recurrences").select("id, end_date, active, start_date").eq("id", tx.recurrence_id).single();
    if (rec) {
      recurrence = { id: rec.id, end_date: rec.end_date, active: rec.active };
      const end = addDays(tx.date, -1);
      await supabase.from("recurrences").update(end < rec.start_date ? { active: false } : { end_date: end }).eq("id", rec.id);
    }
  } else q = q.eq("id", id);
  const { data: rows } = await q;
  const list = rows ?? [tx];

  const label = list.length > 1 ? `${list.length} lançamentos de “${tx.description}” excluídos` : `“${tx.description}” excluído`;
  const { data: trash } = await supabase.from("trash").insert({ label, payload: { rows: list, recurrence } }).select("id").single();
  await supabase.from("trash").delete().lt("created_at", new Date(Date.now() - 7 * 864e5).toISOString());
  check((await supabase.from("transactions").delete().in("id", list.map((r) => r.id))).error);

  if (trash) (await cookies()).set("desfazer", JSON.stringify({ id: trash.id, label }), { maxAge: 60, path: "/", sameSite: "lax" });
  done();
  const back = str(fd, "back");
  if (back) redirect(back);
}

/** Desfaz a última exclusão (volta os lançamentos da lixeira) */
export async function restoreTrash(id: string): Promise<{ error?: string }> {
  try {
    const { supabase } = await requireUser();
    const { data: t } = await supabase.from("trash").select("*").eq("id", id).single();
    if (!t) return { error: "Nada para desfazer." };
    const payload = t.payload as { rows: Record<string, unknown>[]; recurrence: { id: string; end_date: string | null; active: boolean } | null };
    if (payload.recurrence) {
      await supabase.from("recurrences").update({ end_date: payload.recurrence.end_date, active: payload.recurrence.active }).eq("id", payload.recurrence.id);
    }
    check((await supabase.from("transactions").upsert(payload.rows, { onConflict: "id", ignoreDuplicates: true })).error);
    await supabase.from("trash").delete().eq("id", id);
    (await cookies()).delete("desfazer");
    done();
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Não foi possível desfazer." };
  }
}

export async function dismissUndo() {
  (await cookies()).delete("desfazer");
}

/* --------------------------------- Contas --------------------------------- */

export async function createAccount(fd: FormData) {
  const { supabase } = await requireUser();
  check(
    (await supabase.from("accounts").insert({
      name: str(fd, "name") ?? "Nova conta",
      type: str(fd, "type") ?? "corrente",
      initial_balance: parseMoney(fd.get("initial_balance")) || 0,
      color: str(fd, "color") ?? "#059669",
      icon: str(fd, "icon"),
      include_in_total: fd.get("include_in_total") === "on",
    })).error,
  );
  done();
}

export async function archiveAccount(fd: FormData) {
  const { supabase } = await requireUser();
  check((await supabase.from("accounts").update({ archived: fd.get("archived") === "1" }).eq("id", str(fd, "id")!)).error);
  done();
}

export async function toggleInTotal(fd: FormData) {
  const { supabase } = await requireUser();
  check((await supabase.from("accounts").update({ include_in_total: fd.get("on") === "1" }).eq("id", str(fd, "id")!)).error);
  done();
}

/** Ajusta o saldo inicial para o saldo atual bater com o banco */
export async function adjustBalance(fd: FormData) {
  const { supabase } = await requireUser();
  const id = str(fd, "id")!;
  const target = parseMoney(fd.get("balance"));
  if (!Number.isFinite(target)) throw new Error("Saldo inválido.");
  const { data } = await supabase.from("account_balances").select("balance, initial_balance").eq("id", id).single();
  if (!data) throw new Error("Conta não encontrada.");
  const initial = Number(data.initial_balance) + (target - Number(data.balance));
  check((await supabase.from("accounts").update({ initial_balance: initial }).eq("id", id)).error);
  done();
}

/* -------------------------------- Cartões --------------------------------- */

export async function createCard(fd: FormData) {
  const { supabase } = await requireUser();
  check(
    (await supabase.from("cards").insert({
      name: str(fd, "name") ?? "Cartão",
      credit_limit: parseMoney(fd.get("credit_limit")) || 0,
      closing_day: int(fd, "closing_day", 1),
      due_day: int(fd, "due_day", 10),
      pay_account_id: str(fd, "pay_account_id"),
      brand: str(fd, "brand"),
      color: str(fd, "color") ?? "#0e1116",
    })).error,
  );
  done();
}

export async function archiveCard(fd: FormData) {
  const { supabase } = await requireUser();
  check((await supabase.from("cards").update({ archived: fd.get("archived") === "1" }).eq("id", str(fd, "id")!)).error);
  done();
}

export async function payInvoice(fd: FormData) {
  const { supabase } = await requireUser();
  const account_id = str(fd, "account_id");
  if (!account_id) throw new Error("Escolha a conta de pagamento.");
  const card_id = str(fd, "card_id")!;
  const invoice_month = str(fd, "invoice_month")!;
  check(
    (await supabase.from("transactions").insert({
      kind: "pagamento_fatura",
      description: `Pagamento fatura ${str(fd, "card_name") ?? ""}`.trim(),
      amount: money(fd, "amount"),
      date: str(fd, "date") ?? today(),
      account_id, card_id, invoice_month,
      paid: true,
    })).error,
  );
  // Fatura quitada: marca as compras dela como pagas
  const { data: inv } = await supabase.from("card_invoices").select("total, paid").eq("card_id", card_id).eq("invoice_month", invoice_month).maybeSingle();
  if (inv && Number(inv.paid) >= Number(inv.total) - 0.009) {
    await supabase.from("transactions").update({ paid: true }).eq("card_id", card_id).eq("invoice_month", invoice_month).in("kind", ["despesa", "receita"]);
  }
  done();
}

/* ----------------------------- Orçamento e metas -------------------------- */

export async function saveBudget(fd: FormData) {
  const { supabase } = await requireUser();
  const category_id = str(fd, "category_id")!;
  const amount = parseMoney(fd.get("amount"));
  if (!amount || amount <= 0) {
    check((await supabase.from("budgets").delete().eq("category_id", category_id)).error);
  } else {
    check(
      (await supabase.from("budgets").upsert({ category_id, amount }, { onConflict: "user_id,category_id" })).error,
    );
  }
  done();
}

export async function createGoal(fd: FormData) {
  const { supabase } = await requireUser();
  check(
    (await supabase.from("goals").insert({
      name: str(fd, "name") ?? "Meta",
      target_amount: money(fd, "target_amount"),
      current_amount: parseMoney(fd.get("current_amount")) || 0,
      deadline: str(fd, "deadline"),
      account_id: str(fd, "account_id"),
      color: str(fd, "color") ?? "#0ea5e9",
    })).error,
  );
  done();
}

/** Guardar dinheiro na meta (botão "Guardar") */
export async function contributeGoal(fd: FormData) {
  await moveGoal(fd, false);
}

/** Retirar dinheiro da meta (botão "Retirar") */
export async function withdrawGoal(fd: FormData) {
  await moveGoal(fd, true);
}

// Cada botão chama sua própria ação: não depende do navegador enviar qual botão foi tocado
async function moveGoal(fd: FormData, retirar: boolean) {
  const { supabase } = await requireUser();
  const id = str(fd, "id")!;
  const value = parseMoney(fd.get("amount"));
  if (!Number.isFinite(value) || value <= 0) throw new Error("Informe um valor.");
  const { data: g } = await supabase.from("goals").select("name, current_amount, account_id").eq("id", id).single();
  if (!g) throw new Error("Meta não encontrada.");
  const next = Math.max(0, Number(g.current_amount) + (retirar ? -value : value));
  check((await supabase.from("goals").update({ current_amount: next }).eq("id", id)).error);

  // Se a meta tem conta própria, move o dinheiro de verdade entre as contas
  const other = str(fd, "other_account_id");
  if (g.account_id && other && other !== g.account_id) {
    check(
      (await supabase.from("transactions").insert({
        kind: "transferencia",
        description: `${retirar ? "Retirada da meta" : "Guardado na meta"} ${g.name}`,
        amount: value,
        date: today(),
        account_id: retirar ? g.account_id : other,
        to_account_id: retirar ? other : g.account_id,
        paid: true,
      })).error,
    );
  }
  done();
}

export async function deleteGoal(fd: FormData) {
  const { supabase } = await requireUser();
  check((await supabase.from("goals").delete().eq("id", str(fd, "id")!)).error);
  done();
}

/* ------------------------------- Recorrências ----------------------------- */

export async function createRecurrence(fd: FormData) {
  const { supabase } = await requireUser();
  const [type, id] = (str(fd, "source") ?? "").split(":");
  if (!id) throw new Error("Escolha a conta ou o cartão.");
  const start = str(fd, "start_date") ?? today();
  check(
    (await supabase.from("recurrences").insert({
      description: str(fd, "description") ?? "Recorrência",
      amount: money(fd, "amount"),
      kind: str(fd, "kind") ?? "despesa",
      category_id: str(fd, "category_id"),
      account_id: type === "a" ? id : null,
      card_id: type === "c" ? id : null,
      frequency: str(fd, "frequency") ?? "mensal",
      day: Math.min(Math.max(int(fd, "day", Number(start.slice(8, 10))), 1), 31),
      start_date: start,
      end_date: str(fd, "end_date"),
    })).error,
  );
  done();
}

export async function updateRecurrence(fd: FormData) {
  const { supabase } = await requireUser();
  const id = str(fd, "id")!;
  const [type, sid] = (str(fd, "source") ?? "").split(":");
  if (!sid) throw new Error("Escolha a conta ou o cartão.");
  const start = str(fd, "start_date") ?? today();
  check(
    (await supabase.from("recurrences").update({
      description: str(fd, "description") ?? "Recorrência",
      amount: money(fd, "amount"),
      kind: str(fd, "kind") ?? "despesa",
      category_id: str(fd, "category_id"),
      account_id: type === "a" ? sid : null,
      card_id: type === "c" ? sid : null,
      frequency: str(fd, "frequency") ?? "mensal",
      day: Math.min(Math.max(int(fd, "day", 1), 1), 31),
      start_date: start,
      end_date: str(fd, "end_date"),
    }).eq("id", id)).error,
  );
  if (fd.get("apply") === "on") {
    // Refaz os lançamentos futuros ainda não pagos com os novos dados
    const t = today();
    await supabase.from("transactions").delete().eq("recurrence_id", id).eq("paid", false).gte("date", t);
    await supabase.from("transactions").delete().eq("recurrence_id", id).not("card_id", "is", null).gt("date", t);
    const y = addDays(t, -1);
    await supabase.from("recurrences").update({ generated_until: start > y ? null : y }).eq("id", id);
  }
  done();
  redirect("/recorrencias");
}

export async function toggleRecurrence(fd: FormData) {
  const { supabase } = await requireUser();
  check((await supabase.from("recurrences").update({ active: fd.get("active") === "1" }).eq("id", str(fd, "id")!)).error);
  done();
}

export async function deleteRecurrence(fd: FormData) {
  const { supabase } = await requireUser();
  const id = str(fd, "id")!;
  if (fd.get("future") === "1") {
    await supabase.from("transactions").delete().eq("recurrence_id", id).eq("paid", false).gte("date", today());
  }
  check((await supabase.from("recurrences").delete().eq("id", id)).error);
  done();
}

/* ------------------------------ Investimentos ----------------------------- */

export async function createInvestment(fd: FormData) {
  const { supabase } = await requireUser();
  const invested = parseMoney(fd.get("invested_amount")) || 0;
  const current = parseMoney(fd.get("current_value"));
  check(
    (await supabase.from("investments").insert({
      name: str(fd, "name") ?? "Investimento",
      type: str(fd, "type") ?? "renda_fixa",
      institution: str(fd, "institution"),
      ticker: str(fd, "ticker")?.toUpperCase() ?? null,
      quantity: Number.isFinite(parseDecimal(fd.get("quantity"))) ? parseDecimal(fd.get("quantity")) : null,
      invested_amount: invested,
      current_value: Number.isFinite(current) && current > 0 ? current : invested,
    })).error,
  );
  done();
}

export async function updateInvestment(fd: FormData) {
  const { supabase } = await requireUser();
  const id = str(fd, "id")!;
  const { data } = await supabase.from("investments").select("*").eq("id", id).single();
  if (!data) throw new Error("Investimento não encontrado.");
  const aporte = parseMoney(fd.get("aporte"));
  const valor = parseMoney(fd.get("current_value"));
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (Number.isFinite(aporte) && aporte !== 0) {
    patch.invested_amount = Number(data.invested_amount) + aporte;
    patch.current_value = Number(data.current_value) + aporte;
  }
  if (Number.isFinite(valor) && valor > 0) patch.current_value = valor;
  const ticker = str(fd, "ticker");
  if (ticker !== null) patch.ticker = ticker.toUpperCase();
  const qty = parseDecimal(fd.get("quantity"));
  if (Number.isFinite(qty) && qty >= 0 && str(fd, "quantity")) patch.quantity = qty;
  check((await supabase.from("investments").update(patch).eq("id", id)).error);
  done();
}

export async function deleteInvestment(fd: FormData) {
  const { supabase } = await requireUser();
  check((await supabase.from("investments").delete().eq("id", str(fd, "id")!)).error);
  done();
}

/* --------------------------------- Dívidas -------------------------------- */

export async function createDebt(fd: FormData) {
  const { supabase } = await requireUser();
  const rate = parseMoney(fd.get("interest_rate"));
  check(
    (await supabase.from("debts").insert({
      name: str(fd, "name") ?? "Dívida",
      creditor: str(fd, "creditor"),
      installment_amount: money(fd, "installment_amount"),
      total_installments: Math.max(int(fd, "total_installments", 1), 1),
      paid_installments: Math.max(int(fd, "paid_installments", 0), 0),
      interest_rate: Number.isFinite(rate) ? rate : null,
      first_due_date: str(fd, "first_due_date"),
    })).error,
  );
  done();
}

export async function payDebt(fd: FormData) {
  const { supabase } = await requireUser();
  const id = str(fd, "id")!;
  const { data: d } = await supabase.from("debts").select("*").eq("id", id).single();
  if (!d) throw new Error("Dívida não encontrada.");
  if (d.paid_installments >= d.total_installments) throw new Error("Esta dívida já está quitada.");
  const nextNumber = d.paid_installments + 1;
  check((await supabase.from("debts").update({ paid_installments: nextNumber }).eq("id", id)).error);

  const account_id = str(fd, "account_id");
  if (account_id) {
    const { data: cat } = await supabase
      .from("categories").select("id").eq("kind", "despesa").eq("name", "Dívidas").maybeSingle();
    check(
      (await supabase.from("transactions").insert({
        kind: "despesa",
        description: `${d.name} — parcela ${nextNumber}/${d.total_installments}`,
        amount: d.installment_amount,
        date: today(),
        account_id,
        category_id: cat?.id ?? null,
        paid: true,
      })).error,
    );
  }
  done();
}

export async function deleteDebt(fd: FormData) {
  const { supabase } = await requireUser();
  check((await supabase.from("debts").delete().eq("id", str(fd, "id")!)).error);
  done();
}

/* -------------------------------- Categorias ------------------------------ */

export async function createCategory(fd: FormData) {
  const { supabase } = await requireUser();
  check(
    (await supabase.from("categories").insert({
      name: str(fd, "name") ?? "Categoria",
      kind: str(fd, "kind") ?? "despesa",
      color: str(fd, "color") ?? "#64748b",
      icon: str(fd, "icon"),
    })).error,
  );
  done();
}

export async function deleteCategory(fd: FormData) {
  const { supabase } = await requireUser();
  check((await supabase.from("categories").delete().eq("id", str(fd, "id")!)).error);
  done();
}

/* ------------------------- Segurança (verificação em 2 etapas) ------------------------- */

export async function enrollMfa(): Promise<{ id?: string; qr?: string; secret?: string; error?: string }> {
  const { supabase } = await requireUser();
  // remove tentativas antigas não confirmadas
  const { data: list } = await supabase.auth.mfa.listFactors();
  for (const f of list?.all ?? []) if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `App ${Date.now()}` });
  if (error || !data) return { error: error?.message ?? "Não foi possível iniciar." };
  return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

export async function confirmMfa(factorId: string, code: string): Promise<{ error?: string }> {
  const { supabase } = await requireUser();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\D/g, "") });
  if (error) return { error: "Código inválido. Confira o horário do celular e tente de novo." };
  done();
  return {};
}

export async function unenrollMfa(fd: FormData) {
  const { supabase } = await requireUser();
  check((await supabase.auth.mfa.unenroll({ factorId: str(fd, "id")! })).error);
  done();
}

/** Segunda etapa do login */
export async function verifyMfaLogin(fd: FormData) {
  const supabase = await createClient();
  const { data } = await supabase.auth.mfa.listFactors();
  const factor = data?.totp?.[0];
  if (!factor) redirect("/");
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: factor.id,
    code: String(fd.get("code") ?? "").replace(/\D/g, ""),
  });
  if (error) redirect(`/login/mfa?erro=${encodeURIComponent("Código inválido.")}`);
  redirect("/");
}

/* ------------------------------ Preferências ------------------------------ */

export async function saveSettings(fd: FormData) {
  const { supabase, user } = await requireUser();
  check(
    (await supabase.from("user_settings").upsert(
      {
        user_id: user.id,
        alert_days: Math.min(Math.max(int(fd, "alert_days", 3), 1), 15),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    )).error,
  );
  done();
}

/** Agenda de vencimentos: liga (gera link secreto), troca o link ou desliga */
export async function setAgenda(fd: FormData) {
  const { supabase, user } = await requireUser();
  const op = str(fd, "op");
  const calendar_token = op === "desligar" ? null : crypto.randomUUID();
  check(
    (await supabase.from("user_settings").upsert(
      { user_id: user.id, calendar_token, updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    )).error,
  );
  done();
}

/* ------------------------ Regras de categorização ------------------------- */

export async function createRule(fd: FormData) {
  const { supabase } = await requireUser();
  const pattern = (str(fd, "pattern") ?? "").toLowerCase();
  if (!pattern) throw new Error("Informe o texto da regra.");
  check(
    (await supabase.from("category_rules").upsert(
      { pattern, category_id: str(fd, "category_id") },
      { onConflict: "user_id,pattern" },
    )).error,
  );
  done();
}

export async function deleteRule(fd: FormData) {
  const { supabase } = await requireUser();
  check((await supabase.from("category_rules").delete().eq("id", str(fd, "id")!)).error);
  done();
}

/* ------------------------------- Importação ------------------------------- */

export type ImportRow = {
  date: string;
  description: string;
  amount: number;
  kind: "receita" | "despesa";
  external_id: string;
  category_id: string | null;
};

export async function importTransactions(input: {
  source: string;
  rows: ImportRow[];
  rules: { pattern: string; category_id: string }[];
  markPaid: boolean;
}): Promise<{ inserted?: number; skipped?: number; error?: string }> {
  try {
    const { supabase } = await requireUser();
    const [type, sid] = input.source.split(":");
    if (!sid) return { error: "Escolha a conta ou o cartão." };
    let card: { closing_day: number; due_day: number } | null = null;
    if (type === "c") {
      const { data } = await supabase.from("cards").select("closing_day, due_day").eq("id", sid).single();
      card = data;
    }

    const rows = input.rows.filter(
      (r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.amount > 0 && r.description,
    );
    const ids = rows.map((r) => r.external_id);
    const existing = new Set<string>();
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await supabase.from("transactions").select("external_id").in("external_id", ids.slice(i, i + 200));
      for (const r of data ?? []) existing.add(r.external_id as string);
    }
    const fresh = rows.filter((r) => !existing.has(r.external_id));
    const payload = fresh.map((r) => ({
      description: r.description.slice(0, 200),
      amount: Math.round(r.amount * 100) / 100,
      kind: r.kind,
      date: r.date,
      category_id: r.category_id,
      account_id: card ? null : sid,
      card_id: card ? sid : null,
      invoice_month: card ? invoiceMonth(r.date, card.closing_day, card.due_day) : null,
      paid: card ? false : input.markPaid,
      external_id: r.external_id,
    }));
    for (let i = 0; i < payload.length; i += 500) {
      check((await supabase.from("transactions").insert(payload.slice(i, i + 500))).error);
    }
    if (input.rules.length) {
      await supabase
        .from("category_rules")
        .upsert(input.rules.map((r) => ({ pattern: r.pattern.toLowerCase(), category_id: r.category_id })), {
          onConflict: "user_id,pattern",
        });
    }
    done();
    return { inserted: payload.length, skipped: input.rows.length - payload.length };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erro ao importar." };
  }
}

/* --------------------------- Cotações automáticas -------------------------- */

const CRYPTO_IDS: Record<string, string> = {
  BTC: "bitcoin", ETH: "ethereum", SOL: "solana", USDT: "tether", USDC: "usd-coin",
  BNB: "binancecoin", XRP: "ripple", ADA: "cardano", DOGE: "dogecoin", LINK: "chainlink",
};

export async function refreshQuotes(): Promise<{ updated?: number; failed?: string[]; error?: string }> {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("investments").select("id, type, ticker, quantity").not("ticker", "is", null);
  const items = (data ?? []).filter((i) => i.ticker && Number(i.quantity) > 0);
  if (!items.length) return { error: "Cadastre o código (ticker) e a quantidade dos investimentos." };

  const prices = new Map<string, number>();
  const failed: string[] = [];

  const crypto = items.filter((i) => i.type === "cripto");
  if (crypto.length) {
    const ids = [...new Set(crypto.map((i) => CRYPTO_IDS[i.ticker!.toUpperCase()] ?? i.ticker!.toLowerCase()))];
    try {
      const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids.join(",")}&vs_currencies=brl`, {
        cache: "no-store",
      });
      const j = (await r.json()) as Record<string, { brl?: number }>;
      for (const i of crypto) {
        const id = CRYPTO_IDS[i.ticker!.toUpperCase()] ?? i.ticker!.toLowerCase();
        if (j[id]?.brl) prices.set(i.id, j[id].brl!);
      }
    } catch {
      /* segue com os demais */
    }
  }

  const token = process.env.BRAPI_TOKEN ? `?token=${process.env.BRAPI_TOKEN}` : "";
  await Promise.all(
    items
      .filter((i) => i.type !== "cripto")
      .map(async (i) => {
        try {
          const r = await fetch(`https://brapi.dev/api/quote/${encodeURIComponent(i.ticker!.toUpperCase())}${token}`, {
            cache: "no-store",
          });
          const j = (await r.json()) as { results?: { regularMarketPrice?: number }[] };
          const p = j.results?.[0]?.regularMarketPrice;
          if (p) prices.set(i.id, p);
        } catch {
          /* ignora */
        }
      }),
  );

  const now = new Date().toISOString();
  let updated = 0;
  for (const i of items) {
    const p = prices.get(i.id);
    if (!p) {
      failed.push(i.ticker!);
      continue;
    }
    await supabase
      .from("investments")
      .update({ current_value: Math.round(p * Number(i.quantity) * 100) / 100, price_updated_at: now, updated_at: now })
      .eq("id", i.id);
    updated++;
  }
  done();
  return { updated, failed };
}

/* ----------------------------- Modo demonstração ---------------------------- */

export async function seedDemo(): Promise<{ error?: string }> {
  try { await seedDemoData(); return {}; } catch (e) { return { error: e instanceof Error ? e.message : "Erro ao carregar." }; }
}

export async function clearDemo(): Promise<{ error?: string }> {
  try { await clearDemoData(); return {}; } catch (e) { return { error: e instanceof Error ? e.message : "Erro ao apagar." }; }
}

/** Popula 3 meses de movimentações realistas, tudo marcado como demo */
async function seedDemoData() {
  const { supabase } = await requireUser();
  const { count } = await supabase.from("accounts").select("id", { count: "exact", head: true }).eq("demo", true);
  if (count) throw new Error("Os dados de demonstração já estão carregados.");

  const { data: cats } = await supabase.from("categories").select("id, name");
  const cat = (n: string) => cats?.find((c) => c.name === n)?.id ?? null;

  const { data: accs, error: e1 } = await supabase.from("accounts").insert([
    { name: "Conta Demo", type: "corrente", initial_balance: 2500, color: "#0e1116", demo: true },
    { name: "Poupança Demo", type: "poupanca", initial_balance: 8000, color: "#10b981", demo: true },
  ]).select("id, name");
  check(e1);
  const conta = accs!.find((a) => a.name === "Conta Demo")!.id;
  const poup = accs!.find((a) => a.name === "Poupança Demo")!.id;
  const { data: card, error: e2 } = await supabase.from("cards").insert({
    name: "Cartão Demo", credit_limit: 6000, closing_day: 5, due_day: 12, brand: "Visa", pay_account_id: conta, color: "#115e59", demo: true,
  }).select("id, closing_day, due_day").single();
  check(e2);

  const t = today();
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const rows: Record<string, unknown>[] = [];
  const acc = (description: string, amount: number, kind: string, date: string, c: string | null, tags: string[] = []) =>
    rows.push({ description, amount, kind, date, account_id: conta, category_id: c ? cat(c) : null, paid: date <= t, tags, demo: true });
  const buy = (description: string, amount: number, date: string, c: string, tags: string[] = []) =>
    rows.push({ description, amount: Math.round(amount * 100) / 100, kind: "despesa", date, card_id: card!.id,
      invoice_month: invoiceMonth(date, card!.closing_day, card!.due_day), category_id: cat(c), paid: false, tags, demo: true });

  const start = addMonths(t.slice(0, 8) + "01", -2);
  for (let k = 0; k < 3; k++) {
    const m = addMonths(start, k);
    const d = (day: number) => m.slice(0, 8) + String(day).padStart(2, "0");
    acc("Salário", 7200, "receita", d(5), "Salário", ["trabalho"]);
    if (k !== 1) acc("Projeto freelance", 1200 + k * 300, "receita", d(20), "Freelance", ["extra"]);
    acc("Aluguel", 1800, "despesa", d(10), "Moradia", ["casa"]);
    acc("Energia", 160 + Math.round(rnd() * 80), "despesa", d(15), "Contas da casa", ["casa"]);
    acc("Internet", 109.9, "despesa", d(18), "Contas da casa", ["casa"]);
    rows.push({ description: "Guardar na poupança", amount: 500, kind: "transferencia", date: d(6), account_id: conta, to_account_id: poup, paid: d(6) <= t, demo: true });
    for (const day of [3, 10, 17, 24]) buy("Supermercado", 180 + rnd() * 160, d(day), "Mercado", ["casa"]);
    for (const day of [7, 14, 21]) buy("iFood", 35 + rnd() * 50, d(day), "Alimentação");
    for (const day of [8, 22]) buy("Uber", 18 + rnd() * 30, d(day), "Transporte");
    buy("Streaming", 55.9, d(2), "Assinaturas");
    buy("Farmácia", 40 + rnd() * 90, d(12), "Saúde");
    if (k === 1) buy("Show com amigos", 240, d(16), "Lazer", ["lazer"]);
  }
  // compra parcelada 6x
  const pDate = start.slice(0, 8) + "14";
  const first = invoiceMonth(pDate, card!.closing_day, card!.due_day);
  const g = crypto.randomUUID();
  splitInstallments(1800, 6).forEach((v, i) =>
    rows.push({ description: "Notebook", amount: v, kind: "despesa", date: addMonths(pDate, i), card_id: card!.id,
      invoice_month: addMonths(first, i), category_id: cat("Compras"), paid: false, installment_group: g,
      installment_number: i + 1, installment_total: 6, demo: true }));
  const future = rows.filter((r) => String(r.date) > t && r.card_id);
  const keep = rows.filter((r) => !future.includes(r) || r.installment_group);
  check((await supabase.from("transactions").insert(keep)).error);

  // paga as faturas já vencidas
  const { data: invs } = await supabase.from("card_invoices").select("invoice_month, total").eq("card_id", card!.id);
  for (const i of invs ?? []) {
    const due = i.invoice_month.slice(0, 8) + String(card!.due_day).padStart(2, "0");
    if (due < t) {
      await supabase.from("transactions").insert({ kind: "pagamento_fatura", description: "Pagamento fatura Cartão Demo", amount: i.total,
        date: due, account_id: conta, card_id: card!.id, invoice_month: i.invoice_month, paid: true, demo: true });
      await supabase.from("transactions").update({ paid: true }).eq("card_id", card!.id).eq("invoice_month", i.invoice_month).eq("kind", "despesa");
    }
  }
  await supabase.from("goals").insert({ name: "Viagem (demo)", target_amount: 12000, current_amount: 3500, deadline: addMonths(t, 10), account_id: poup, color: "#2563eb", demo: true });
  done();
}

async function clearDemoData() {
  const { supabase } = await requireUser();
  await supabase.from("transactions").delete().eq("demo", true);
  await supabase.from("recurrences").delete().eq("demo", true);
  await supabase.from("goals").delete().eq("demo", true);
  await supabase.from("cards").delete().eq("demo", true);
  check((await supabase.from("accounts").delete().eq("demo", true)).error);
  done();
}

/* ------------------------------ Seus dados (LGPD) ----------------------------- */

/** Apaga todos os lançamentos, contas, cartões e planejamento; mantém login e categorias */
export async function deleteAllData(fd: FormData) {
  const { supabase } = await requireUser();
  if (String(fd.get("confirm") ?? "").trim().toUpperCase() !== "APAGAR") throw new Error("Digite APAGAR para confirmar.");
  for (const t of ["transactions", "recurrences", "budgets", "goals", "investments", "debts", "category_rules", "trash", "net_worth_snapshots", "cards", "accounts"]) {
    check((await supabase.from(t).delete().not("user_id", "is", null)).error);
  }
  await supabase.from("accounts").insert({ name: "Carteira", type: "carteira", icon: "wallet" });
  done();
  redirect("/");
}
