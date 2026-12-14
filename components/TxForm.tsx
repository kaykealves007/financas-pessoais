"use client";

import { useRef, useState, useTransition } from "react";
import { createTransaction } from "@/app/actions";
import type { Account, Card, Category } from "@/lib/types";

export type Recent = {
  description: string;
  amount: number;
  kind: "receita" | "despesa";
  category_id: string | null;
  account_id: string | null;
  card_id: string | null;
};

type Props = {
  accounts: Account[];
  cards: Card[];
  categories: Category[];
  today: string;
  recent?: Recent[];
  onSaved?: () => void;
  initialKind?: "despesa" | "receita" | "transferencia";
  initialCard?: boolean;
};

const KINDS = [
  { v: "despesa", label: "Despesa", on: "on !text-rose-600" },
  { v: "receita", label: "Receita", on: "on !text-emerald-600" },
  { v: "transferencia", label: "Transferir", on: "on !text-blue-600" },
] as const;

export function TxForm({ accounts, cards, categories, today, recent = [], onSaved, initialKind = "despesa", initialCard = false }: Props) {
  const firstSource = initialCard && cards[0] ? `c:${cards[0].id}` : accounts[0] ? `a:${accounts[0].id}` : cards[0] ? `c:${cards[0].id}` : "";
  const [kind, setKind] = useState<(typeof KINDS)[number]["v"]>(initialKind);
  const [source, setSource] = useState(firstSource);
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  // Transferência: "Para" sempre começa numa conta diferente de "De"
  const [fromAcc, setFromAcc] = useState(accounts[0]?.id ?? "");
  const [toAcc, setToAcc] = useState(accounts.find((a) => a.id !== accounts[0]?.id)?.id ?? "");
  const otherThan = (id: string) => accounts.find((a) => a.id !== id)?.id ?? "";
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  const isCard = source.startsWith("c:");
  // estorno no cartão abate uma categoria de despesa
  const cats = categories.filter((c) => c.kind === (kind === "receita" && !isCard ? "receita" : "despesa"));
  const listId = "recentes-" + (onSaved ? "q" : "p");

  /** Ao escolher uma descrição já usada, preenche categoria, conta e valor */
  function fillFromRecent(desc: string) {
    const r = recent.find((x) => x.description.toLowerCase() === desc.trim().toLowerCase());
    if (!r) return;
    setKind(r.kind);
    if (r.category_id) setCategory(r.category_id);
    setSource(r.card_id ? `c:${r.card_id}` : `a:${r.account_id}`);
    setAmount(String(r.amount).replace(".", ","));
  }

  function submit(fd: FormData) {
    setError(null);
    setOk(false);
    start(async () => {
      const res = await createTransaction(fd);
      if (res.error) return setError(res.error);
      ref.current?.reset();
      setAmount("");
      setCategory("");
      setOk(true);
      onSaved?.();
    });
  }

  return (
    <form ref={ref} action={submit} className="space-y-3">
      <input type="hidden" name="kind" value={kind} />
      <div className="seg grid-cols-3">
        {KINDS.map((k) => (
          <button
            type="button"
            key={k.v}
            onClick={() => {
              setKind(k.v);
              setCategory("");
            }}
            className={kind === k.v ? k.on : ""}
          >
            {k.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 block">
          <span className="label">Descrição</span>
          <input
            name="description"
            list={listId}
            className="input"
            autoComplete="off"
            onChange={(e) => fillFromRecent(e.target.value)}
            placeholder={kind === "transferencia" ? "Transferência" : "Ex.: Mercado, Salário..."}
            required={kind !== "transferencia"}
          />
          <datalist id={listId}>
            {recent.filter((r) => kind === "transferencia" || r.kind === kind).map((r) => (
              <option key={r.description} value={r.description} />
            ))}
          </datalist>
        </label>
        <label className="col-span-2 block text-center">
          <span className="sr-only">Valor (R$)</span>
          <span className={`n flex items-baseline justify-center gap-1 text-[44px] font-extrabold ${kind === "despesa" ? "text-rose-600" : kind === "receita" ? "text-emerald-600" : "text-blue-600"}`}>
            <span className="text-2xl">R$</span>
            <input name="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" required
              className="w-48 bg-transparent text-center outline-none placeholder:text-current placeholder:opacity-30" />
          </span>
        </label>
        <label className="col-span-2 block">
          <span className="label">Data</span>
          <input name="date" type="date" defaultValue={today} className="input" required />
        </label>

        {kind === "transferencia" ? (
          <>
            <label className="block">
              <span className="label">De</span>
              <select
                name="account_id"
                className="input"
                required
                value={fromAcc}
                onChange={(e) => {
                  setFromAcc(e.target.value);
                  if (e.target.value === toAcc) setToAcc(otherThan(e.target.value));
                }}
              >
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label">Para</span>
              <select
                name="to_account_id"
                className="input"
                required
                value={toAcc}
                onChange={(e) => {
                  setToAcc(e.target.value);
                  if (e.target.value === fromAcc) setFromAcc(otherThan(e.target.value));
                }}
              >
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
          </>
        ) : (
          <>
            <label className="block">
              <span className="label">{kind === "receita" ? "Entrar em" : "Pagar com"}</span>
              <select name="source" className="input" value={source} onChange={(e) => setSource(e.target.value)} required>
                <optgroup label="Contas">
                  {accounts.map((a) => <option key={a.id} value={`a:${a.id}`}>{a.name}</option>)}
                </optgroup>
                {cards.length > 0 && (
                  <optgroup label={kind === "receita" ? "Estorno/crédito no cartão" : "Cartões de crédito"}>
                    {cards.map((c) => <option key={c.id} value={`c:${c.id}`}>💳 {c.name}</option>)}
                  </optgroup>
                )}
              </select>
            </label>
            <label className="block">
              <span className="label">Categoria</span>
              <select name="category_id" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Sem categoria</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className={`block ${kind === "receita" && isCard ? "hidden" : ""}`}>
              <span className="label">Parcelas</span>
              <select name="installments" className="input" defaultValue="1">
                {Array.from({ length: 48 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>{n === 1 ? "À vista" : `${n}x`}</option>
                ))}
              </select>
            </label>
            {!isCard && (
              <label className="flex items-end gap-2 pb-2 text-sm">
                <input type="checkbox" name="paid" defaultChecked className="h-4 w-4 accent-emerald-600" />
                {kind === "receita" ? "Já recebido" : "Já pago"}
              </label>
            )}
          </>
        )}
        <label className="col-span-2 block">
          <span className="label">Tags (opcional)</span>
          <input name="tags" className="input" placeholder="viagem, trabalho" autoComplete="off" />
        </label>
        {kind !== "transferencia" && (
          <label className="col-span-2 flex items-center gap-2 text-sm">
            <input type="checkbox" name="repeat" className="h-4 w-4 accent-emerald-600" />
            Repetir todo mês (conta fixa)
          </label>
        )}
        <label className="col-span-2 block">
          <span className="label">Observação (opcional)</span>
          <input name="notes" className="input" />
        </label>
      </div>

      {error && <p className="neg text-sm">{error}</p>}
      {ok && !error && <p className="pos text-sm">Lançamento salvo ✓</p>}
      <button className="btn h-14 w-full text-base" disabled={pending}>{pending ? "Salvando..." : "Salvar lançamento"}</button>
      {isCard && kind === "despesa" && (
        <p className="muted text-xs">No cartão, as parcelas vão para as faturas seguintes automaticamente.</p>
      )}
      {isCard && kind === "receita" && (
        <p className="muted text-xs">Estorno ou crédito: abate da fatura e do limite usado, e reduz o gasto da categoria escolhida.</p>
      )}
    </form>
  );
}
