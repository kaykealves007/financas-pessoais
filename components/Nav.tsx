"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight, BarChart3, Home, LayoutGrid, Plus, Repeat, Settings, Tags, Target, TrendingUp, Upload, Wallet,
} from "lucide-react";
import { openQuickAdd } from "./QuickAdd";

const main = [
  { href: "/", label: "Início", icon: Home },
  { href: "/lancamentos", label: "Lançamentos", icon: ArrowLeftRight },
  { href: "/contas", label: "Contas e cartões", icon: Wallet },
  { href: "/planejamento", label: "Planejar", icon: Target },
  { href: "/patrimonio", label: "Patrimônio", icon: TrendingUp },
];
const extra = [
  { href: "/relatorios", label: "Relatórios", icon: BarChart3 },
  { href: "/importar", label: "Importar extrato", icon: Upload },
  { href: "/recorrencias", label: "Recorrências", icon: Repeat },
  { href: "/categorias", label: "Categorias e regras", icon: Tags },
  { href: "/ajustes", label: "Ajustes", icon: Settings },
];
const inMore = ["/mais", "/patrimonio", ...extra.map((e) => e.href)];

function isActive(path: string, href: string) {
  if (href === "/") return path === "/";
  if (href === "/mais") return inMore.some((p) => path.startsWith(p));
  return path.startsWith(href);
}

export function SideNav() {
  const path = usePathname();
  return (
    <nav className="hidden w-56 shrink-0 flex-col gap-1 md:flex">
      {[...main, ...extra].map(({ href, label, icon: Icon }, i) => (
        <Link
          key={href}
          href={href}
          className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition ${i === main.length ? "mt-5" : ""} ${
            isActive(path, href)
              ? "bg-ink text-white dark:bg-white dark:text-ink"
              : "text-sub hover:bg-black/5 hover:text-ink dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
          }`}
        >
          <Icon size={18} className={isActive(path, href) ? "text-emerald-400 dark:text-emerald-600" : ""} /> {label}
        </Link>
      ))}
    </nav>
  );
}

/** Barra flutuante escura do celular, com o "+" no meio */
export function BottomNav() {
  const path = usePathname();
  const items = [
    { href: "/", label: "Início", icon: Home },
    { href: "/lancamentos", label: "Lançamentos", icon: ArrowLeftRight },
    null,
    { href: "/contas", label: "Contas e cartões", icon: Wallet },
    { href: "/planejamento", label: "Planejar", icon: Target },
  ];
  return (
    <nav
      aria-label="Navegação"
      className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 flex h-[68px] items-center justify-around rounded-3xl bg-ink shadow-[0_12px_30px_rgba(14,17,22,.25)] md:hidden dark:bg-[#161c24]"
    >
      {items.map((it) =>
        it ? (
          <Link
            key={it.href}
            href={it.href}
            aria-label={it.label}
            className={`grid h-12 w-12 place-items-center rounded-2xl transition ${
              isActive(path, it.href) ? "bg-ink-2 text-emerald-400 dark:bg-[#232b36]" : "text-[#a7b0be]"
            }`}
          >
            <it.icon size={22} />
          </Link>
        ) : (
          <button
            key="add"
            onClick={() => openQuickAdd()}
            aria-label="Novo lançamento"
            className="-mt-8 grid h-14 w-14 place-items-center rounded-[20px] bg-emerald-500 text-[#04281c] shadow-[0_10px_24px_rgba(16,185,129,.45)] transition active:scale-95"
          >
            <Plus size={26} strokeWidth={2.6} />
          </button>
        ),
      )}
    </nav>
  );
}

export function MobileExtras() {
  return (
    <div className="flex items-center gap-2 md:hidden">
      <Link href="/mais" className="icon-btn" aria-label="Mais opções"><LayoutGrid size={19} /></Link>
    </div>
  );
}
