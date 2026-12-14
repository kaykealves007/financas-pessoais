"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { FileUp } from "lucide-react";
import { importTransactions, type ImportRow } from "@/app/actions";
import { categorize, parseStatement, rulePattern, type ParsedRow } from "@/lib/importers";
import { brl, dateLabel } from "@/lib/format";
import type { Account, Card, Category, CategoryRule } from "@/lib/types";

type Row = ParsedRow & { on: boolean; category_id: string | null; manual: boolean };

export function Importer({ accounts, cards, categories, rules }: { accounts: Account[]; cards: Card[]; categories: Category[]; rules: CategoryRule[] }) {
  const [source, setSource] = useState(accounts[0] ? `a:${accounts[0].id}` : "");
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [invert, setInvert] = useState(false);
  const [markPaid, setMarkPaid] = useState(true);
  const [learn, setLearn] = useState(true);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const isCard = source.startsWith("c:");

  async function onFile(f: File | undefined) {
    if (!f) return;
    setMsg(null);
    setFileName(f.name);
    const buf = await f.arrayBuffer();
    // bancos brasileiros às vezes exportam em latin1
    let text = new TextDecoder("utf-8").decode(buf);
    if (text.includes("�")) text = new TextDecoder("windows-1252").decode(buf);
    const res = parseStatement(f.name, text);
    if (res.error) setMsg({ error: res.error });
    setRows(res.rows.map((r) => ({ ...r, on: true, manual: false, category_id: categorize(r.description, rules) })));
    // fatura de cartão em CSV costuma trazer compras como valores positivos
    const positives = res.rows.filter((r) => r.amount > 0).length;
    setInvert(isCard && positives > res.rows.length / 2);
  }

  const view = useMemo(
    () =>
      rows.map((r) => {
        const signed = invert ? -r.amount : r.amount;
        const kind: "receita" | "despesa" = signed > 0 ? "receita" : "despesa";
        return { ...r, kind, value: Math.abs(signed), refund: isCard && kind === "receita" };
      }),
    [rows, invert, isCard],
  );
  const selected = view.filter((r) => r.on);
  const totalIn = selected.filter((r) => r.kind === "receita").reduce((s, r) => s + r.value, 0);
  const totalOut = selected.filter((r) => r.kind === "despesa").reduce((s, r) => s + r.value, 0);

  function update(i: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  }

  function run() {
    setMsg(null);
    const payload: ImportRow[] = selected.map((r) => ({
      date: r.date, description: r.description, amount: r.value, kind: r.kind, external_id: r.id, category_id: r.category_id,
    }));
    const newRules = learn
      ? [...new Map(
          selected.filter((r) => r.manual && r.category_id && rulePattern(r.description))
            .map((r) => [rulePattern(r.description), { pattern: rulePattern(r.description), category_id: r.category_id! }]),
        ).values()]
      : [];
    start(async () => {
      const res = await importTransactions({ source, rows: payload, rules: newRules, markPaid });
      if (res.error) return setMsg({ error: res.error });
      setMsg({ ok: `${res.inserted} lançamento(s) importado(s)${res.skipped ? `, ${res.skipped} ignorado(s) por já existirem` : ""}.` });
      setRows([]);
      setFileName("");
    });
  }

  return (
    <div className="space-y-4">
      <div className="card grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">Importar para</span>
          <select className="input" value={source} onChange={(e) => setSource(e.target.value)}>
            <optgroup label="Contas">{accounts.map((a) => <option key={a.id} value={`a:${a.id}`}>{a.name}</option>)}</optgroup>
            {cards.length > 0 && <optgroup label="Cartões (fatura)">{cards.map((c) => <option key={c.id} value={`c:${c.id}`}>💳 {c.name}</option>)}</optgroup>}
          </select>
        </label>
        <label className="block">
          <span className="label">Arquivo OFX ou CSV</span>
          <span className="input flex cursor-pointer items-center gap-2">
            <FileUp size={16} className="text-emerald-600" />
            <span className="truncate">{fileName || "Escolher arquivo"}</span>
            <input type="file" accept=".ofx,.csv,.txt,text/csv" className="sr-only" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; /* permite escolher o mesmo arquivo de novo */ }} />
          </span>
        </label>
        <p className="muted text-xs sm:col-span-2">
          No app do banco, procure “Exportar extrato” em OFX (Money/Quicken) ou CSV. Lançamentos já importados são ignorados automaticamente.
        </p>
      </div>

      {msg?.error && <p className="neg text-sm">{msg.error}</p>}
      {msg?.ok && (
        <p className="pos text-sm">{msg.ok} <Link href="/lancamentos" className="underline">Ver lançamentos</Link></p>
      )}

      {rows.length > 0 && (
        <>
          <div className="card space-y-2 text-sm">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <span>{selected.length} de {rows.length} selecionados</span>
              <span className="pos">Entradas {brl(totalIn)}</span>
              <span className="neg">Saídas {brl(totalOut)}</span>
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
              Valores positivos no arquivo são despesas (comum em fatura de cartão)
            </label>
            {!isCard && (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={markPaid} onChange={(e) => setMarkPaid(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
                Marcar como pagos/recebidos
              </label>
            )}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={learn} onChange={(e) => setLearn(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
              Lembrar as categorias que eu escolher (cria regras)
            </label>
            <div className="flex gap-2 pt-1">
              <button className="btn-soft" onClick={() => setRows((rs) => rs.map((r) => ({ ...r, on: true })))}>Marcar todos</button>
              <button className="btn-soft" onClick={() => setRows((rs) => rs.map((r) => ({ ...r, on: false })))}>Desmarcar</button>
            </div>
          </div>

          <ul className="card divide-y divide-slate-100 !p-0 dark:divide-slate-800">
            {view.map((r, i) => (
              <li key={r.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 ${!r.on ? "opacity-50" : ""}`}>
                <input type="checkbox" checked={r.on} onChange={(e) => update(i, { on: e.target.checked })}
                  className="h-4 w-4 accent-emerald-600" aria-label="Importar" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{r.description}</p>
                  <p className="muted text-xs">{dateLabel(r.date, true)}{r.refund && " · estorno/crédito no cartão"}</p>
                </div>
                <span className={`text-sm font-medium tabular-nums ${r.kind === "receita" ? "pos" : "neg"}`}>
                  {r.kind === "receita" ? "" : "-"}{brl(r.value)}
                </span>
                <select
                  value={r.category_id ?? ""}
                  onChange={(e) => update(i, { category_id: e.target.value || null, manual: true })}
                  className={`input basis-full !py-1 text-xs sm:basis-44 ${r.category_id ? "" : "!border-amber-400"}`}
                >
                  <option value="">Sem categoria</option>
                  {categories.filter((c) => c.kind === (r.refund ? "despesa" : r.kind)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </li>
            ))}
          </ul>

          <button className="btn w-full" disabled={pending || selected.length === 0} onClick={run}>
            {pending ? "Importando..." : `Importar ${selected.length} lançamento(s)`}
          </button>
        </>
      )}
    </div>
  );
}
