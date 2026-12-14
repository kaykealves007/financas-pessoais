"use client";

import { useState, useTransition } from "react";
import { Sparkles, Trash2 } from "lucide-react";
import { clearDemo, seedDemo } from "@/app/actions";
import { Button } from "@/components/ui/button";

export function DemoControls({ loaded }: { loaded: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <p className="muted text-sm">
        Cria a “Conta Demo”, a “Poupança Demo” e o “Cartão Demo” com 3 meses de salário, contas fixas, mercado, iFood, Uber,
        uma compra em 6x, faturas pagas e uma meta. Tudo fica marcado e sai com um toque, sem mexer nos seus dados.
      </p>
      <div className="flex flex-wrap gap-2">
        {!loaded && (
          <Button disabled={pending} onClick={() => start(async () => { const r = await seedDemo(); setMsg(r.error ?? "Dados de demonstração carregados."); })}>
            <Sparkles size={16} /> {pending ? "Carregando..." : "Carregar dados de demonstração"}
          </Button>
        )}
        {loaded && (
          <Button variant={confirm ? "destructive" : "outline"} disabled={pending}
            onClick={() => {
              if (!confirm) { setConfirm(true); setTimeout(() => setConfirm(false), 4000); return; }
              start(async () => { const r = await clearDemo(); setConfirm(false); setMsg(r.error ?? "Dados de demonstração apagados."); });
            }}>
            <Trash2 size={16} /> {confirm ? "Confirmar: apagar demo" : "Apagar dados de demonstração"}
          </Button>
        )}
      </div>
      {msg && <p className="text-sm font-semibold">{msg}</p>}
    </div>
  );
}
