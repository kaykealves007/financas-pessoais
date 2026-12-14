// Leitura de extratos OFX e CSV (rodam no navegador e nos testes)

export type ParsedRow = { date: string; description: string; amount: number; id: string };

function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export function normalize(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** "1.234,56" | "-1234.56" | "R$ 10,00" | "(50,00)" -> número */
export function parseAmount(raw: string): number {
  let s = raw.trim().replace(/R\$|\s/g, "");
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (s.endsWith("-")) { neg = true; s = s.slice(0, -1); }
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? (neg ? -Math.abs(n) : n) : NaN;
}

/** dd/mm/aaaa, dd/mm/aa, aaaa-mm-dd, aaaammdd -> aaaa-mm-dd */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  m = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

export function parseOFX(text: string): ParsedRow[] {
  const rows: ParsedRow[] = [];
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  for (const b0 of blocks) {
    const b = b0.split(/<\/STMTTRN>/i)[0];
    const get = (tag: string) => b.match(new RegExp(`<${tag}>([^<\\r\\n]*)`, "i"))?.[1]?.trim() ?? "";
    const date = parseDate(get("DTPOSTED"));
    const amount = parseAmount(get("TRNAMT"));
    const description = (get("MEMO") || get("NAME") || "Sem descrição").replace(/\s+/g, " ");
    if (!date || !Number.isFinite(amount) || amount === 0) continue;
    const fitid = get("FITID");
    rows.push({ date, description, amount, id: `ofx:${fitid || hash(date + amount + description)}` });
  }
  return rows;
}

function splitCSVLine(line: string, sep: string) {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q;
    } else if (c === sep && !q) { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

export function parseCSV(text: string): { rows: ParsedRow[]; error?: string } {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], error: "Arquivo vazio." };
  const head = lines.findIndex((l) => /data|date/i.test(l));
  const hIdx = head >= 0 ? head : 0;
  const sep = [";", "\t", ","].sort((a, b) => lines[hIdx].split(b).length - lines[hIdx].split(a).length)[0];
  const cols = splitCSVLine(lines[hIdx], sep).map(normalize);
  const find = (re: RegExp) => cols.findIndex((c) => re.test(c));
  const di = find(/^data|date/);
  const vi = find(/valor|amount|quantia|montante/);
  let ti = find(/descri|hist|title|titulo|memo|lancamento|estabelecimento|detalhe/);
  const ii = find(/identificador|^id$/);
  if (di < 0 || vi < 0) return { rows: [], error: "Não encontrei as colunas de data e valor no CSV." };
  if (ti < 0) ti = cols.findIndex((_, i) => i !== di && i !== vi);

  const rows: ParsedRow[] = [];
  const seen = new Map<string, number>();
  for (const line of lines.slice(hIdx + 1)) {
    const f = splitCSVLine(line, sep);
    const date = parseDate(f[di] ?? "");
    const amount = parseAmount(f[vi] ?? "");
    if (!date || !Number.isFinite(amount) || amount === 0) continue;
    const description = (f[ti] ?? "").replace(/\s+/g, " ") || "Sem descrição";
    const key = `${date}|${amount}|${normalize(description)}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    rows.push({ date, description, amount, id: ii >= 0 && f[ii] ? `csv:${f[ii]}` : `csv:${hash(key)}:${n}` });
  }
  return { rows };
}

export function parseStatement(name: string, text: string): { rows: ParsedRow[]; error?: string } {
  if (/\.ofx$/i.test(name) || /<OFX>|<STMTTRN>/i.test(text)) {
    const rows = parseOFX(text);
    return rows.length ? { rows } : { rows, error: "Nenhum lançamento encontrado no OFX." };
  }
  return parseCSV(text);
}

/** Aplica a regra de maior texto que aparece na descrição */
const words = (s: string) => normalize(s).replace(/[^a-z0-9]+/g, " ").trim();

export function categorize(description: string, rules: { pattern: string; category_id: string }[]) {
  const d = ` ${words(description)} `;
  let best: { pattern: string; category_id: string } | null = null;
  for (const r of rules) {
    const p = words(r.pattern);
    if (p && d.includes(p) && (!best || p.length > best.pattern.length)) best = { pattern: p, category_id: r.category_id };
  }
  return best?.category_id ?? null;
}

/** Sugere o texto da regra a partir da descrição ("IFOOD *RESTAURANTE 123" -> "ifood restaurante") */
export function rulePattern(description: string) {
  return normalize(description)
    .replace(/[^a-z\s]/g, " ")
    .split(" ")
    .filter((w) => w.length > 2 && !["compra", "pix", "debito", "credito", "pagamento", "parcela", "transferencia", "enviada", "recebida", "enviado", "recebido", "com", "cartao"].includes(w))
    .slice(0, 2)
    .join(" ");
}
