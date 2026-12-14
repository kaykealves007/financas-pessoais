"use client";

import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CreditCard, Upload } from "lucide-react";
import { openQuickAdd } from "./QuickAdd";

const btn = "chip h-12 gap-2.5 rounded-2xl pl-2.5 pr-4 text-[15px]";
const ico = "grid h-7 w-7 place-items-center rounded-[10px]";

export function QuickActions() {
  return (
    <nav aria-label="Ações rápidas" className="no-scrollbar up -mx-5 flex gap-2.5 overflow-x-auto px-5 md:mx-0 md:px-0" style={{ animationDelay: ".08s" }}>
      <button onClick={() => openQuickAdd("despesa")} className={btn}><span className={`${ico} bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300`}><ArrowUpRight size={16} /></span>Despesa</button>
      <button onClick={() => openQuickAdd("receita")} className={btn}><span className={`${ico} bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300`}><ArrowDownLeft size={16} /></span>Receita</button>
      <button onClick={() => openQuickAdd("despesa", true)} className={btn}><span className={`${ico} bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300`}><CreditCard size={16} /></span>Compra no cartão</button>
      <button onClick={() => openQuickAdd("transferencia")} className={btn}><span className={`${ico} bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300`}><ArrowLeftRight size={16} /></span>Transferir</button>
      <Link href="/importar" className={btn}><span className={`${ico} bg-mist text-ink dark:bg-white/10 dark:text-white`}><Upload size={16} /></span>Importar extrato</Link>
    </nav>
  );
}
