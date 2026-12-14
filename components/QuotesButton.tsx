"use client";

import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { refreshQuotes } from "@/app/actions";

export function QuotesButton() {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        className="btn-soft"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await refreshQuotes();
            if (r.error) return setMsg(r.error);
            setMsg(`${r.updated} atualizado(s)${r.failed?.length ? ` · sem cotação: ${r.failed.join(", ")}` : ""}`);
          })
        }
      >
        <RefreshCw size={14} className={pending ? "animate-spin" : ""} /> Atualizar cotações
      </button>
      {msg && <span className="muted text-[11px]">{msg}</span>}
    </div>
  );
}
