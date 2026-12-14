import { describe, expect, it } from "vitest";
import { buildMonthReport, goalPlan } from "@/lib/report";
import type { Category } from "@/lib/types";

const cats: Category[] = [
  { id: "mer", name: "Mercado", kind: "despesa", color: "#f00" },
  { id: "laz", name: "Lazer", kind: "despesa", color: "#0f0" },
];
const tx = (date: string, amount: number, kind: "despesa" | "receita", category_id: string | null, card_id: string | null = null) =>
  ({ date, amount, kind, category_id, card_id });

describe("relatório do mês", () => {
  const txs = [
    tx("2026-11-05", 400, "despesa", "mer"),
    tx("2026-11-20", 200, "despesa", "mer"),
    tx("2026-11-10", 300, "despesa", "laz"),
    tx("2026-11-01", 5000, "receita", null),
    tx("2026-12-03", 500, "despesa", "mer"),
    tx("2026-12-04", 50, "receita", "mer", "cartao"), // estorno no cartão
    tx("2026-12-01", 5200, "receita", null),
    tx("2026-10-15", 900, "despesa", "mer"),
  ];
  const r = buildMonthReport(txs, cats, "2026-12-01", "2026-12-14");

  it("compara com o mês anterior até o mesmo dia quando o mês está em andamento", () => {
    expect(r.inProgress).toBe(true);
    expect(r.totals.despesas).toBe(450);
    expect(r.totals.despesasAnt).toBe(900);
    expect(r.totals.despesasAntAteDia).toBe(700); // 05/11 + 10/11 (20/11 fica de fora)
    expect(r.totals.receitas).toBe(5200); // estorno não é receita
    expect(r.totals.media3Despesas).toBeCloseTo((900 + 900 + 0) / 3);
  });

  it("variação por categoria e quem mais mudou", () => {
    const mer = r.categories.find((c) => c.id === "mer")!;
    expect(mer.atual).toBe(450);
    expect(mer.anterior).toBe(600);
    expect(mer.deltaPct).toBeCloseTo(-25);
    const laz = r.categories.find((c) => c.id === "laz")!;
    expect(laz.atual).toBe(0);
    expect(r.cairam.map((c) => c.id)).toEqual(["laz", "mer"]);
    expect(r.subiram).toEqual([]);
  });

  it("série vai até o mês escolhido e começa no primeiro mês com lançamentos", () => {
    expect(r.trend.months).toEqual(["2026-10-01", "2026-11-01", "2026-12-01"]);
    expect(r.trend.series[0].id).toBe("mer");
    expect(r.trend.series[0].values).toEqual([900, 600, 450]);
  });
  it("com histórico longo mostra 12 meses", () => {
    const longo = buildMonthReport([tx("2026-01-10", 10, "despesa", "mer"), ...txs], cats, "2026-12-01", "2026-12-14");
    expect(longo.trend.months).toHaveLength(12);
    expect(longo.trend.months[0]).toBe("2026-01-01");
  });
});

describe("plano das metas", () => {
  it("calcula quanto guardar por mês até o prazo", () => {
    const p = goalPlan({ target_amount: 12000, current_amount: 2000, deadline: "2027-05-31" }, "2026-12-14");
    expect(p.status).toBe("no-prazo");
    expect(p.mesesRestantes).toBe(6); // dez, jan, fev, mar, abr, mai
    expect(p.porMes).toBeCloseTo(10000 / 6);
  });
  it("marca concluída, sem prazo e atrasada", () => {
    expect(goalPlan({ target_amount: 100, current_amount: 100, deadline: null }, "2026-12-14").status).toBe("concluida");
    expect(goalPlan({ target_amount: 100, current_amount: 10, deadline: null }, "2026-12-14").status).toBe("sem-prazo");
    expect(goalPlan({ target_amount: 100, current_amount: 10, deadline: "2026-11-30" }, "2026-12-14").status).toBe("atrasada");
  });
});
