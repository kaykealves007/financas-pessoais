import { describe, expect, it } from "vitest";
import { alarmTrigger, buildCalendar, icsEscape, icsFold } from "@/lib/ics";

describe("agenda .ics", () => {
  it("escapa e quebra linhas longas sem partir acentos", () => {
    expect(icsEscape("a;b,c\\d\ne")).toBe(String.raw`a\;b\,c\\d\ne`);
    const line = "SUMMARY:" + "ção ".repeat(40);
    const folded = icsFold(line);
    for (const part of folded.split("\r\n")) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(folded.split("\r\n ").join("")).toBe(line);
  });

  it("alarme às 9h N dias antes", () => {
    expect(alarmTrigger(0)).toBe("PT9H");
    expect(alarmTrigger(1)).toBe("-PT15H");
    expect(alarmTrigger(3)).toBe("-PT63H");
  });

  it("monta eventos de dia inteiro com valor e link", () => {
    const ics = buildCalendar(
      [
        { uid: "tx-1", title: "Luz", due: "2026-12-20", amount: 150.5, kind: "despesa", url: "/lancamentos/1" },
        { uid: "tx-2", title: "Salário", due: "2026-12-31", amount: "5000", kind: "receita", url: "/lancamentos/2" },
      ],
      { baseUrl: "https://app.test", alertDays: 2, now: new Date("2026-12-14T12:00:00Z") },
    );
    const flat = ics.replace(/\r\n /g, "");
    expect(flat).toContain("BEGIN:VCALENDAR");
    expect(flat).toContain("DTSTART;VALUE=DATE:20261220");
    expect(flat).toContain("DTEND;VALUE=DATE:20261221");
    expect(flat).toMatch(/SUMMARY:Pagar: Luz · R\$\s150\\,50/);
    expect(flat).toMatch(/SUMMARY:Receber: Salário · R\$\s5\.000\\,00/);
    expect(flat).toContain("URL:https://app.test/lancamentos/1");
    expect(flat).toContain("TRIGGER:-PT39H");
    expect(flat).toContain("TRIGGER:PT9H");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});
