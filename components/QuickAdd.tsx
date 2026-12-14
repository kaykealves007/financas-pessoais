"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { TxForm, type Recent } from "./TxForm";
import type { Account, Card, Category } from "@/lib/types";

type Kind = "despesa" | "receita" | "transferencia";

/** Abre o lançamento rápido de qualquer lugar (barra de baixo, atalhos do Início) */
export function openQuickAdd(kind: Kind = "despesa", card = false) {
  window.dispatchEvent(new CustomEvent("quickadd", { detail: { kind, card } }));
}

export function QuickAdd(props: { accounts: Account[]; cards: Card[]; categories: Category[]; recent: Recent[]; today: string }) {
  const [open, setOpen] = useState(false);
  const [opts, setOpts] = useState<{ kind: Kind; card: boolean }>({ kind: "despesa", card: false });
  const [n, setN] = useState(0);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    const onOpen = (e: Event) => {
      setOpts((e as CustomEvent<{ kind: Kind; card: boolean }>).detail ?? { kind: "despesa", card: false });
      setN((x) => x + 1);
      setOpen(true);
    };
    addEventListener("quickadd", onOpen);
    return () => removeEventListener("quickadd", onOpen);
  }, []);

  return (
    <>
      <button
        onClick={() => openQuickAdd()}
        aria-label="Novo lançamento"
        className="fixed right-8 bottom-8 z-30 hidden h-14 w-14 place-items-center rounded-[20px] bg-emerald-500 text-[#04281c] shadow-[0_10px_24px_rgba(16,185,129,.45)] transition hover:bg-emerald-400 active:scale-95 md:grid"
      >
        <Plus size={26} strokeWidth={2.6} />
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <SheetTitle>Novo lançamento</SheetTitle>
          <SheetDescription>Receita, despesa, compra no cartão ou transferência</SheetDescription>
          <TxForm key={n} {...props} initialKind={opts.kind} initialCard={opts.card} onSaved={() => setTimeout(() => setOpen(false), 700)} />
        </SheetContent>
      </Sheet>
    </>
  );
}
