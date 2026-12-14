"use client";

import { useEffect, useState, useTransition } from "react";
import { dismissUndo, restoreTrash } from "@/app/actions";
import { Button } from "@/components/ui/button";

/** Aviso "Excluído · Desfazer" que aparece por alguns segundos após excluir */
export function UndoToast({ undo }: { undo: { id: string; label: string } | null }) {
  const [item, setItem] = useState(undo);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    setItem(undo);
    if (!undo) return;
    const t = setTimeout(() => { setItem(null); dismissUndo(); }, 10000);
    return () => clearTimeout(t);
  }, [undo]);
  if (!item && !msg) return null;
  return (
    <div role="status" className="up fixed inset-x-4 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-sm text-white shadow-xl md:bottom-28 dark:bg-white dark:text-ink">
      <span className="min-w-0 flex-1">{msg ?? item?.label}</span>
      {item && !msg && (
        <Button size="sm" variant="default" disabled={pending}
          onClick={() => start(async () => {
            const r = await restoreTrash(item.id);
            setItem(null);
            setMsg(r.error ?? "Restaurado.");
            setTimeout(() => setMsg(null), 2500);
          })}>
          Desfazer
        </Button>
      )}
    </div>
  );
}
