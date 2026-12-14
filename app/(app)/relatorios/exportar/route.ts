import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { getAccounts, getCards } from "@/lib/data";
import { today } from "@/lib/format";
import { getYearReport } from "@/lib/report";
import { createClient } from "@/lib/supabase/server";

const MONEY = '"R$" #,##0.00;[Red]-"R$" #,##0.00';
const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") return NextResponse.redirect(new URL("/login/mfa", request.url));

  const ano = new URL(request.url).searchParams.get("ano");
  const year = ano && /^\d{4}$/.test(ano) ? Number(ano) : Number(today().slice(0, 4));
  const [r, accounts, cards] = await Promise.all([getYearReport(supabase, year), getAccounts(supabase, true), getCards(supabase, true)]);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Finanças Pessoais";
  const header = (ws: ExcelJS.Worksheet) => {
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF059669" } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
  };

  // Resumo mensal (com fórmulas)
  const res = wb.addWorksheet("Resumo mensal");
  res.columns = [
    { header: "Mês", key: "m", width: 10 },
    { header: "Receitas", key: "r", width: 16, style: { numFmt: MONEY } },
    { header: "Despesas", key: "d", width: 16, style: { numFmt: MONEY } },
    { header: "Saldo", key: "s", width: 16, style: { numFmt: MONEY } },
    { header: "Poupança", key: "p", width: 12, style: { numFmt: "0.0%" } },
  ];
  r.months.forEach((m, i) => {
    const row = i + 2;
    res.addRow({
      m: MESES[i],
      r: Math.round(m.receitas * 100) / 100,
      d: Math.round(m.despesas * 100) / 100,
      s: { formula: `B${row}-C${row}` },
      p: { formula: `IF(B${row}=0,"",D${row}/B${row})` },
    });
  });
  const total = res.addRow({
    m: "Total",
    r: { formula: "SUM(B2:B13)" },
    d: { formula: "SUM(C2:C13)" },
    s: { formula: "B14-C14" },
    p: { formula: 'IF(B14=0,"",D14/B14)' },
  });
  total.font = { bold: true };
  header(res);

  // Categorias x meses
  const cat = wb.addWorksheet("Categorias");
  cat.columns = [{ header: "Categoria", key: "c", width: 22 }, ...MESES.map((m, i) => ({ header: m, key: `m${i}`, width: 12, style: { numFmt: MONEY } })), { header: "Total", key: "t", width: 14, style: { numFmt: MONEY } }];
  r.byCategory.forEach((c, k) => {
    const row: Record<string, unknown> = { c: c.label, t: { formula: `SUM(B${k + 2}:M${k + 2})` } };
    c.values.forEach((v, i) => (row[`m${i}`] = Math.round(v * 100) / 100));
    cat.addRow(row);
  });
  header(cat);

  // Lançamentos
  const lan = wb.addWorksheet("Lançamentos");
  lan.columns = [
    { header: "Data", key: "date", width: 12, style: { numFmt: "dd/mm/yyyy" } },
    { header: "Descrição", key: "description", width: 36 },
    { header: "Tipo", key: "kind", width: 10 },
    { header: "Categoria", key: "category", width: 20 },
    { header: "Conta/Cartão", key: "source", width: 22 },
    { header: "Parcela", key: "inst", width: 9 },
    { header: "Valor", key: "amount", width: 16, style: { numFmt: MONEY } },
    { header: "Pago", key: "paid", width: 7 },
  ];
  for (const t of r.txs) {
    lan.addRow({
      date: new Date(`${t.date}T12:00:00Z`),
      description: t.description,
      kind: t.kind === "receita" ? "Receita" : "Despesa",
      category: r.categories.find((c) => c.id === t.category_id)?.name ?? "",
      source: t.card_id ? cards.find((c) => c.id === t.card_id)?.name : accounts.find((a) => a.id === t.account_id)?.name,
      inst: t.installment_total ? `${t.installment_number}/${t.installment_total}` : "",
      amount: t.kind === "receita" ? Number(t.amount) : -Number(t.amount),
      paid: t.paid ? "Sim" : "Não",
    });
  }
  lan.autoFilter = { from: "A1", to: "H1" };
  header(lan);

  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="financas-${year}.xlsx"`,
    },
  });
}
