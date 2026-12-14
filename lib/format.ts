// Datas são sempre strings ISO 'YYYY-MM-DD' para evitar problemas de fuso.

export const TZ = "America/Sao_Paulo";

export function brl(n: number | string | null | undefined) {
  return Number(n ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function pct(n: number) {
  return `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

/** Aceita "1.234,56", "1234,56", "1234.56", "10.000" (dez mil), "R$ 10" */
export function parseMoney(v: FormDataEntryValue | null): number {
  let s = String(v ?? "").trim().replace(/[R$\s]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  // Sem vírgula e com pontos separando grupos de 3 dígitos: é milhar ("10.000", "1.234.567")
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

/** Como parseMoney, mas sem arredondar (quantidades de cotas, cripto) */
export function parseDecimal(v: FormDataEntryValue | null): number {
  let s = String(v ?? "").trim().replace(/\s/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  return s === "" ? NaN : Number(s);
}

export function ymd(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
}

export function parts(iso: string): [number, number, number] {
  const [y, m, d] = iso.split("-").map(Number);
  return [y, m, d || 1];
}

export function daysInMonth(y: number, m: number) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

export function monthStart(iso: string) {
  return iso.slice(0, 7) + "-01";
}

export function monthEnd(iso: string) {
  const [y, m] = parts(iso);
  return ymd(y, m, daysInMonth(y, m));
}

export function addMonths(iso: string, n: number) {
  const [y, m, d] = parts(iso);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const ty = target.getUTCFullYear();
  const tm = target.getUTCMonth() + 1;
  return ymd(ty, tm, Math.min(d, daysInMonth(ty, tm)));
}

export function addDays(iso: string, n: number) {
  const [y, m, d] = parts(iso);
  return ymd(y, m, d + n);
}

/** Converte ?m=YYYY-MM em 'YYYY-MM-01' (ou mês atual) */
export function monthFromParam(p?: string | string[]) {
  const s = Array.isArray(p) ? p[0] : p;
  if (s && /^\d{4}-\d{2}$/.test(s)) return `${s}-01`;
  return monthStart(today());
}

export function monthLabel(iso: string, short = false) {
  const [y, m] = parts(iso);
  const d = new Date(Date.UTC(y, m - 1, 15));
  if (short) {
    const mon = d.toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", "");
    return `${mon.charAt(0).toUpperCase()}${mon.slice(1)}/${String(y).slice(2)}`;
  }
  const s = d.toLocaleDateString("pt-BR", {
    month: short ? "short" : "long",
    year: short ? "2-digit" : "numeric",
    timeZone: "UTC",
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function dateLabel(iso: string, withYear = false) {
  const [y, m, d] = parts(iso);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    weekday: withYear ? undefined : "short",
    timeZone: "UTC",
  });
}

export function str(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  const s = v == null ? "" : String(v).trim();
  return s === "" ? null : s;
}

export function int(fd: FormData, key: string, fallback = 0) {
  const n = parseInt(String(fd.get(key) ?? ""), 10);
  return Number.isFinite(n) ? n : fallback;
}
