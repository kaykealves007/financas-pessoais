import { describe, expect, it } from "vitest";
import { addMonths, brl, monthEnd, monthFromParam, parseDecimal, parseMoney } from "@/lib/format";

describe("dinheiro em formato brasileiro", () => {
  it("lê valores digitados", () => {
    expect(parseMoney("1.234,56")).toBe(1234.56);
    expect(parseMoney("R$ 10")).toBe(10);
    expect(parseMoney("1234.5")).toBe(1234.5);
    expect(parseMoney("abc")).toBeNaN();
  });
  it("ponto como milhar no padrão brasileiro", () => {
    expect(parseMoney("10.000")).toBe(10000);
    expect(parseMoney("1.500")).toBe(1500);
    expect(parseMoney("R$ 1.234.567")).toBe(1234567);
    expect(parseMoney("45.9")).toBe(45.9); // decimal com ponto continua valendo
    expect(parseMoney("0.500")).toBe(0.5);
    expect(parseMoney("12.50")).toBe(12.5);
  });
  it("quantidades sem arredondar", () => {
    expect(parseDecimal("0,00012345")).toBe(0.00012345);
  });
  it("formata em reais", () => {
    expect(brl(1250).replace(/\s/g, " ")).toBe("R$ 1.250,00");
  });
});

describe("datas sem bug de fuso", () => {
  it("soma meses respeitando o fim do mês", () => {
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2026-12-15", -12)).toBe("2025-12-15");
    expect(addMonths("2026-11-30", 3)).toBe("2027-02-28");
  });
  it("fim do mês", () => {
    expect(monthEnd("2028-02-10")).toBe("2028-02-29");
  });
  it("lê ?m=AAAA-MM e ignora valor inválido", () => {
    expect(monthFromParam("2026-07")).toBe("2026-07-01");
    expect(monthFromParam("julho")).toMatch(/^\d{4}-\d{2}-01$/);
  });
});

import { authErrorMessage } from "@/lib/authErrors";
describe("authErrorMessage", () => {
  it("traduz e-mail já cadastrado", () => {
    expect(authErrorMessage({ code: "user_already_exists", message: "User already registered" })).toMatch(/já tem conta/);
  });
  it("traduz credenciais inválidas e limite de tentativas", () => {
    expect(authErrorMessage({ code: "invalid_credentials" })).toBe("E-mail ou senha inválidos.");
    expect(authErrorMessage({ code: "over_request_rate_limit" })).toMatch(/Muitas tentativas/);
  });
  it("usa mensagem genérica para erro desconhecido", () => {
    expect(authErrorMessage({ message: "boom" })).toMatch(/Não foi possível/);
  });
});
