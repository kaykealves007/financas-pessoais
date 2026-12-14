"use client";

import { useState, useTransition } from "react";
import { confirmMfa, enrollMfa } from "@/app/actions";

export function MfaSetup() {
  const [step, setStep] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!step)
    return (
      <div>
        <button
          className="btn"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await enrollMfa();
              if (r.error || !r.id) return setMsg(r.error ?? "Erro");
              setStep({ id: r.id, qr: r.qr!, secret: r.secret! });
            })
          }
        >
          Ativar verificação em 2 etapas
        </button>
        {msg && <p className="neg mt-2 text-sm">{msg}</p>}
      </div>
    );

  return (
    <div className="space-y-3">
      <p className="text-sm">1. Escaneie o QR code no Google Authenticator, Microsoft Authenticator ou 1Password.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={step.qr} alt="QR code para o app autenticador" className="h-44 w-44 rounded-xl bg-white p-2" />
      <p className="muted text-xs break-all">Ou digite a chave: <code>{step.secret}</code></p>
      <p className="text-sm">2. Digite o código de 6 dígitos que aparece no app:</p>
      <div className="flex gap-2">
        <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={7}
          className="input max-w-40 text-center tracking-widest" placeholder="000000" />
        <button
          className="btn"
          disabled={pending || code.replace(/\D/g, "").length !== 6}
          onClick={() =>
            start(async () => {
              const r = await confirmMfa(step.id, code);
              if (r.error) return setMsg(r.error);
              setStep(null);
              setMsg(null);
            })
          }
        >
          Confirmar
        </button>
      </div>
      {msg && <p className="neg text-sm">{msg}</p>}
    </div>
  );
}
