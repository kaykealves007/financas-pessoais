import { brl } from "./format";

export type AgendaItem = {
  uid: string;
  title: string;
  due: string; // AAAA-MM-DD
  amount: number | string;
  kind: "despesa" | "receita" | "fatura" | "divida" | string;
  url: string;
};

/** Escapa texto conforme RFC 5545 */
export function icsEscape(text: string) {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Quebra linhas com mais de 75 bytes (UTF-8), sem partir caracteres */
export function icsFold(line: string) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // linhas seguintes começam com espaço
    if (size + n > limit) {
      out.push(cur);
      cur = "";
      size = 0;
    }
    cur += ch;
    size += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const ymd = (iso: string) => iso.slice(0, 10).replace(/-/g, "");

function nextDay(iso: string) {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function stamp(now: Date) {
  return now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Alarme às 9h, `days` dias antes do vencimento (evento de dia inteiro começa à 0h) */
export function alarmTrigger(days: number) {
  const hours = days * 24 - 9;
  return hours <= 0 ? `PT${-hours}H` : `-PT${hours}H`;
}

export function summaryFor(item: AgendaItem) {
  const valor = brl(Number(item.amount));
  if (item.kind === "receita") return `Receber: ${item.title} · ${valor}`;
  return `Pagar: ${item.title} · ${valor}`;
}

/** Monta o calendário .ics de vencimentos */
export function buildCalendar(
  items: AgendaItem[],
  opts: { baseUrl: string; alertDays: number; now?: Date },
) {
  const now = opts.now ?? new Date();
  const days = Math.min(Math.max(Math.round(opts.alertDays || 0), 0), 15);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Financas Pessoais//Vencimentos//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Finanças · Vencimentos",
    "X-WR-CALDESC:Contas\\, faturas e parcelas a vencer",
    "X-WR-TIMEZONE:America/Sao_Paulo",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];
  for (const it of items) {
    const link = `${opts.baseUrl}${it.url}`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${it.uid}@financas-pessoais`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;VALUE=DATE:${ymd(it.due)}`,
      `DTEND;VALUE=DATE:${ymd(nextDay(it.due))}`,
      `SUMMARY:${icsEscape(summaryFor(it))}`,
      `DESCRIPTION:${icsEscape(`Abrir no app: ${link}`)}`,
      `URL:${link}`,
      "TRANSP:TRANSPARENT",
    );
    const alarms = new Set([days, 0]);
    for (const d of alarms) {
      lines.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${icsEscape(summaryFor(it))}`,
        `TRIGGER:${alarmTrigger(d)}`,
        "END:VALARM",
      );
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(icsFold).join("\r\n") + "\r\n";
}
