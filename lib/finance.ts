import { addDays, addMonths, daysInMonth, parts, ymd } from "./format";
import type { Recurrence } from "./types";

/**
 * Mês de vencimento da fatura (1º dia do mês) para uma compra no cartão.
 * Compras no dia do fechamento ou depois vão para a fatura seguinte.
 */
export function invoiceMonth(date: string, closingDay: number, dueDay: number) {
  const [y, m, d] = parts(date);
  const closesNext = d >= Math.min(closingDay, daysInMonth(y, m)) ? 1 : 0;
  const dueNext = dueDay <= closingDay ? 1 : 0;
  return ymd(y, m + closesNext + dueNext, 1);
}

/** Data de vencimento de uma fatura */
export function invoiceDueDate(invoiceMonthIso: string, dueDay: number) {
  const [y, m] = parts(invoiceMonthIso);
  return ymd(y, m, Math.min(dueDay, daysInMonth(y, m)));
}

/** Divide um valor em N parcelas; centavos de diferença vão para a 1ª */
export function splitInstallments(total: number, n: number) {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / n);
  const rest = cents - base * n;
  return Array.from({ length: n }, (_, i) => (base + (i === 0 ? rest : 0)) / 100);
}

/** Datas em que uma recorrência acontece dentro de [from, until] */
export function occurrences(r: Recurrence, from: string, until: string) {
  const out: string[] = [];
  const end = r.end_date && r.end_date < until ? r.end_date : until;
  const start = r.start_date > from ? r.start_date : from;
  if (start > end) return out;

  if (r.frequency === "semanal") {
    let d = r.start_date;
    while (d < start) d = addDays(d, 7);
    for (; d <= end; d = addDays(d, 7)) out.push(d);
  } else if (r.frequency === "anual") {
    for (let i = 0; ; i++) {
      const d = addMonths(r.start_date, 12 * i);
      if (d > end) break;
      if (d >= start) out.push(d);
    }
  } else {
    let [y, m] = parts(start);
    for (let guard = 0; guard < 120; guard++, m++) {
      const dt = new Date(Date.UTC(y, m - 1, 1));
      const yy = dt.getUTCFullYear();
      const mm = dt.getUTCMonth() + 1;
      const d = ymd(yy, mm, Math.min(r.day, daysInMonth(yy, mm)));
      if (d > end) break;
      if (d >= start) out.push(d);
    }
  }
  return out;
}

/** Valor restante de uma dívida */
export function debtRemaining(d: { installment_amount: number; total_installments: number; paid_installments: number }) {
  return Math.max(0, d.total_installments - d.paid_installments) * Number(d.installment_amount);
}

/**
 * Valor presente das últimas k parcelas de uma dívida (antecipação, como no CDC):
 * cada parcela j é descontada por (1 + i)^j. Taxa em % ao mês.
 */
export function advanceValue(pmt: number, ratePct: number | null, remaining: number, k = remaining) {
  const i = (ratePct ?? 0) / 100;
  const n = Math.max(0, remaining);
  const kk = Math.min(Math.max(0, k), n);
  let pv = 0;
  for (let j = n - kk + 1; j <= n; j++) pv += i > 0 ? pmt / Math.pow(1 + i, j) : pmt;
  const nominal = kk * pmt;
  return { pagar: Math.round(pv * 100) / 100, nominal, economia: Math.round((nominal - pv) * 100) / 100 };
}

type Flow = { kind: string; amount: number | string; card_id?: string | null };

/** Quanto o lançamento pesa nas despesas: compra soma, estorno no cartão abate */
export function expenseOf(t: Flow) {
  if (t.kind === "despesa") return Number(t.amount);
  if (t.kind === "receita" && t.card_id) return -Number(t.amount);
  return 0;
}

/** Receita de verdade (estorno no cartão não é receita) */
export function incomeOf(t: Flow) {
  return t.kind === "receita" && !t.card_id ? Number(t.amount) : 0;
}

export const isRefund = (t: Flow) => t.kind === "receita" && !!t.card_id;
