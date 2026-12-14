import { NextResponse } from "next/server";
import { getAccounts, getCards, getCategories, sourceName } from "@/lib/data";
import { monthEnd, monthFromParam } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Tx } from "@/lib/types";

const KIND: Record<string, string> = { receita: "Receita", despesa: "Despesa", transferencia: "Transferência", pagamento_fatura: "Pagamento de fatura" };

/** CSV dos lançamentos com os mesmos filtros da tela (abre direto no Excel) */
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") return NextResponse.redirect(new URL("/login/mfa", request.url));

  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const month = monthFromParam(sp.m);
  const de = /^\d{4}-\d{2}-\d{2}$/.test(sp.de ?? "") ? sp.de : month;
  const ate = /^\d{4}-\d{2}-\d{2}$/.test(sp.ate ?? "") ? sp.ate : monthEnd(month);

  let q = supabase.from("transactions").select("*").gte("date", de).lte("date", ate).order("date");
  if (sp.q) {
    const term = sp.q.replace(/[,()*%]/g, " ").trim();
    if (term) q = q.or(`description.ilike.*${term}*,tags.cs.{${term.toLowerCase().replace(/^#/, "")}}`);
  }
  if (sp.cat) q = q.eq("category_id", sp.cat);
  if (sp.src?.startsWith("a:")) q = q.or(`account_id.eq.${sp.src.slice(2)},to_account_id.eq.${sp.src.slice(2)}`);
  if (sp.src?.startsWith("c:")) q = q.eq("card_id", sp.src.slice(2));
  if (sp.st === "pendente") q = q.eq("paid", false).is("card_id", null).in("kind", ["receita", "despesa"]);
  if (sp.st === "pago") q = q.eq("paid", true);
  if (sp.tipo === "receita" || sp.tipo === "despesa") q = q.eq("kind", sp.tipo);

  const [{ data }, accounts, cards, categories] = await Promise.all([q, getAccounts(supabase, true), getCards(supabase, true), getCategories(supabase)]);
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const num = (n: number) => n.toFixed(2).replace(".", ",");
  const lines = [["Data", "Descrição", "Tipo", "Categoria", "Conta/Cartão", "Parcela", "Valor", "Status", "Tags", "Observação"].join(";")];
  for (const t of (data ?? []) as Tx[]) {
    const v = t.kind === "receita" || t.kind === "transferencia" ? Number(t.amount) : -Number(t.amount);
    lines.push([
      t.date.split("-").reverse().join("/"),
      t.description,
      t.kind === "receita" && t.card_id ? "Estorno no cartão" : KIND[t.kind],
      categories.find((c) => c.id === t.category_id)?.name ?? "",
      sourceName(t, accounts, cards),
      t.installment_total ? `${t.installment_number}/${t.installment_total}` : "",
      num(v),
      t.paid ? "Pago" : "Pendente",
      (t.tags ?? []).join(", "),
      t.notes ?? "",
    ].map(esc).join(";"));
  }
  return new NextResponse("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="lancamentos-${de}-a-${ate}.csv"`,
    },
  });
}
