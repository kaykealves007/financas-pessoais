import { describe, expect, it } from "vitest";
import { categorize, parseAmount, parseCSV, parseDate, parseOFX, rulePattern } from "@/lib/importers";

describe("valores e datas de extrato", () => {
  it.each([["-1.234,56", -1234.56], ["R$ 1.234,56", 1234.56], ["-45.9", -45.9], ["1,234.50", 1234.5], ["(50,00)", -50], ["30,00-", -30]])("%s", (a, b) => {
    expect(parseAmount(a)).toBe(b);
  });
  it("datas", () => {
    expect(parseDate("05/12/2026")).toBe("2026-12-05");
    expect(parseDate("5/1/26")).toBe("2026-01-05");
    expect(parseDate("20261205120000[-3:BRT]")).toBe("2026-12-05");
  });
});

describe("OFX", () => {
  it("lê lançamentos com e sem tags de fechamento", () => {
    const ofx = `<OFX><BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261202000000[-3:BRT]
<TRNAMT>-52.90
<FITID>abc1
<MEMO>Compra no débito - IFOOD *REST
</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261205<TRNAMT>9800,00<FITID>abc2<NAME>SALARIO EMPRESA</STMTTRN>
</BANKTRANLIST></OFX>`;
    expect(parseOFX(ofx)).toEqual([
      { date: "2026-12-02", description: "Compra no débito - IFOOD *REST", amount: -52.9, id: "ofx:abc1" },
      { date: "2026-12-05", description: "SALARIO EMPRESA", amount: 9800, id: "ofx:abc2" },
    ]);
  });
});

describe("CSV", () => {
  it("fatura do cartão (vírgula, valores positivos)", () => {
    const r = parseCSV("date,category,title,amount\n2026-12-01,restaurante,iFood *Restaurante,45.90\n2026-12-03,,Pagamento recebido,-500.00");
    expect(r.rows.map((x) => [x.date, x.description, x.amount])).toEqual([["2026-12-01", "iFood *Restaurante", 45.9], ["2026-12-03", "Pagamento recebido", -500]]);
  });
  it("extrato com identificador do banco", () => {
    const r = parseCSV("Data,Valor,Identificador,Descrição\n01/12/2026,-120.50,id-1,Pix enviado");
    expect(r.rows[0]).toMatchObject({ date: "2026-12-01", amount: -120.5, id: "csv:id-1" });
  });
  it("ponto e vírgula, aspas e linhas repetidas viram lançamentos distintos", () => {
    const r = parseCSV('data;lançamento;valor\n02/12/2026;"SUPERMERCADO; EXTRA";-1.234,56\n02/12/2026;"SUPERMERCADO; EXTRA";-1.234,56');
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0].description).toBe("SUPERMERCADO; EXTRA");
    expect(r.rows[0].id).not.toBe(r.rows[1].id);
  });
  it("avisa quando faltam colunas", () => {
    expect(parseCSV("nome;outra\na;b").error).toBeTruthy();
  });
});

describe("categorização automática", () => {
  it("usa a regra mais específica e ignora acentos e pontuação", () => {
    const rules = [{ pattern: "ifood", category_id: "A" }, { pattern: "ifood rest", category_id: "B" }, { pattern: "farmacia", category_id: "S" }];
    expect(categorize("IFOOD *RESTAURANTE", rules)).toBe("B");
    expect(categorize("Farmácia São João", rules)).toBe("S");
    expect(categorize("Padaria", rules)).toBeNull();
  });
  it("sugere o texto da regra", () => {
    expect(rulePattern("Compra no débito - IFOOD *REST 123")).toBe("ifood rest");
  });
});
