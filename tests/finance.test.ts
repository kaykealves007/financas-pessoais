import { describe, expect, it } from "vitest";
import { advanceValue, debtRemaining, expenseOf, incomeOf, invoiceDueDate, invoiceMonth, occurrences, splitInstallments } from "@/lib/finance";
import type { Recurrence } from "@/lib/types";

describe("fatura do cartão", () => {
  it("compra antes do fechamento cai na fatura do mês", () => {
    expect(invoiceMonth("2026-12-02", 3, 10)).toBe("2026-12-01");
  });
  it("compra no dia do fechamento vai para a fatura seguinte", () => {
    expect(invoiceMonth("2026-12-03", 3, 10)).toBe("2027-01-01");
  });
  it("vencimento no mês seguinte ao fechamento", () => {
    expect(invoiceMonth("2026-12-20", 25, 5)).toBe("2027-01-01");
    expect(invoiceMonth("2026-12-26", 25, 5)).toBe("2027-02-01");
  });
  it("fechamento dia 30 em fevereiro usa o último dia do mês", () => {
    expect(invoiceMonth("2027-02-27", 30, 8)).toBe("2027-03-01");
    expect(invoiceMonth("2027-02-28", 30, 8)).toBe("2027-04-01");
  });
  it("virada de ano", () => {
    expect(invoiceMonth("2026-12-28", 25, 5)).toBe("2027-02-01");
  });
  it("vencimento dia 31 em mês curto", () => {
    expect(invoiceDueDate("2027-02-01", 31)).toBe("2027-02-28");
    expect(invoiceDueDate("2028-02-01", 31)).toBe("2028-02-29");
  });
});

describe("parcelamento", () => {
  it("divide e a diferença de centavos vai para a 1ª parcela", () => {
    expect(splitInstallments(100, 3)).toEqual([33.34, 33.33, 33.33]);
  });
  it("a soma das parcelas é sempre o total", () => {
    for (const [v, n] of [[1999.99, 7], [0.05, 3], [5400, 10], [123.45, 12]] as const) {
      const sum = splitInstallments(v, n).reduce((a, b) => a + b, 0);
      expect(Math.round(sum * 100)).toBe(Math.round(v * 100));
    }
  });
});

describe("recorrências", () => {
  const base: Recurrence = {
    id: "r", description: "", amount: 1, kind: "despesa", category_id: null, account_id: "a", card_id: null,
    frequency: "mensal", day: 1, start_date: "2026-01-01", end_date: null, active: true, generated_until: null,
  };
  it("mensal no dia 31 respeita meses curtos", () => {
    expect(occurrences({ ...base, day: 31, start_date: "2026-12-13" }, "2026-12-13", "2027-02-28")).toEqual(["2026-12-31", "2027-01-31", "2027-02-28"]);
  });
  it("começa depois do dia: primeiro lançamento no mês seguinte", () => {
    expect(occurrences({ ...base, day: 5, start_date: "2026-12-13" }, "2026-12-13", "2027-01-31")).toEqual(["2027-01-05"]);
  });
  it("semanal", () => {
    expect(occurrences({ ...base, frequency: "semanal", start_date: "2026-12-01" }, "2026-12-20", "2027-01-05")).toEqual(["2026-12-22", "2026-12-29", "2027-01-05"]);
  });
  it("anual", () => {
    expect(occurrences({ ...base, frequency: "anual", start_date: "2025-03-10" }, "2026-01-01", "2027-12-31")).toEqual(["2026-03-10", "2027-03-10"]);
  });
  it("respeita a data de término", () => {
    expect(occurrences({ ...base, day: 10, start_date: "2026-12-01", end_date: "2027-01-15" }, "2026-12-01", "2027-03-31")).toEqual(["2026-12-10", "2027-01-10"]);
  });
});

describe("estorno no cartão", () => {
  it("abate despesa e não conta como receita", () => {
    const estorno = { kind: "receita", amount: 50, card_id: "c" };
    expect(expenseOf(estorno)).toBe(-50);
    expect(incomeOf(estorno)).toBe(0);
  });
  it("receita em conta é receita; transferência não é nada", () => {
    expect(incomeOf({ kind: "receita", amount: 10, card_id: null })).toBe(10);
    expect(expenseOf({ kind: "transferencia", amount: 10 })).toBe(0);
    expect(incomeOf({ kind: "transferencia", amount: 10 })).toBe(0);
  });
});

describe("dívidas", () => {
  it("valor restante", () => {
    expect(debtRemaining({ installment_amount: 1340, total_installments: 48, paid_installments: 19 })).toBe(38860);
  });
  it("quitação antecipada desconta juros compostos", () => {
    const pv = (1340 * (1 - Math.pow(1.0139, -29))) / 0.0139;
    expect(advanceValue(1340, 1.39, 29).pagar).toBeCloseTo(pv, 1);
  });
  it("antecipar a última parcela", () => {
    expect(advanceValue(1340, 1.39, 29, 1).pagar).toBeCloseTo(1340 / Math.pow(1.0139, 29), 1);
  });
  it("sem juros não há desconto", () => {
    expect(advanceValue(1000, null, 5)).toEqual({ pagar: 5000, nominal: 5000, economia: 0 });
  });
});
