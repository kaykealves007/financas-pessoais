"use client";

import { useState } from "react";
import { advanceValue } from "@/lib/finance";
import { brl } from "@/lib/format";

export function DebtSimulator({ pmt, rate, remaining }: { pmt: number; rate: number | null; remaining: number }) {
  const [k, setK] = useState(Math.min(3, remaining));
  const all = advanceValue(pmt, rate, remaining);
  const part = advanceValue(pmt, rate, remaining, k);
  return (
    <details className="mt-2 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
      <summary className="cursor-pointer text-xs font-medium text-emerald-700 dark:text-emerald-400">Simular quitação / antecipação</summary>
      {!rate && <p className="muted mt-2 text-xs">Informe a taxa de juros da dívida para calcular o desconto. Sem ela, o valor é o nominal.</p>}
      <div className="mt-2 space-y-2">
        <p>
          <b>Quitar tudo hoje:</b> {brl(all.pagar)}
          {all.economia > 0 && <span className="pos"> · economia de {brl(all.economia)}</span>}
        </p>
        <label className="block">
          <span className="label">Antecipar as últimas {k} parcela(s)</span>
          <input type="range" min={1} max={Math.max(1, remaining)} value={k} onChange={(e) => setK(Number(e.target.value))} className="w-full accent-emerald-600" />
        </label>
        <p>
          Pagar {brl(part.pagar)} em vez de {brl(part.nominal)}
          {part.economia > 0 && <span className="pos"> · economia de {brl(part.economia)}</span>}. A dívida termina {k} {k === 1 ? "mês" : "meses"} antes.
        </p>
        <p className="muted text-xs">Antecipar sempre as últimas parcelas dá o maior desconto. Confirme o valor exato com o credor (direito garantido pelo CDC).</p>
      </div>
    </details>
  );
}
