import Link from "next/link";
import { BarChart3, ChevronRight, LogOut, Repeat, Settings, Tags, TrendingUp, Upload } from "lucide-react";
import { signOut } from "@/app/actions";
import { PageHeader } from "@/components/kit";
import { SubmitButton } from "@/components/SubmitButton";
import { InstallApp } from "@/components/InstallApp";

export const metadata = { title: "Mais" };

const items = [
  { href: "/patrimonio", icon: TrendingUp, title: "Patrimônio", text: "Investimentos, dívidas e patrimônio líquido" },
  { href: "/relatorios", icon: BarChart3, title: "Relatórios", text: "Visão do ano, categorias mês a mês, exportar" },
  { href: "/importar", icon: Upload, title: "Importar extrato", text: "Arquivo OFX ou CSV do banco ou do cartão" },
  { href: "/recorrencias", icon: Repeat, title: "Recorrências", text: "Salário, aluguel, assinaturas" },
  { href: "/categorias", icon: Tags, title: "Categorias e regras", text: "Organização e categorização automática" },
  { href: "/ajustes", icon: Settings, title: "Ajustes", text: "Lembretes, verificação em 2 etapas e backup" },
];

export default function Mais() {
  return (
    <>
      <PageHeader title="Mais" />
      <div className="mb-4"><InstallApp /></div>
      <ul className="card divide-y divide-slate-100 !p-0 dark:divide-slate-800">
        {items.map(({ href, icon: Icon, title, text }) => (
          <li key={href}>
            <Link href={href} className="flex items-center gap-3 px-4 py-3.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><Icon size={18} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{title}</span>
                <span className="muted block text-xs">{text}</span>
              </span>
              <ChevronRight size={16} className="muted" />
            </Link>
          </li>
        ))}
      </ul>
      <form action={signOut} className="mt-4">
        <SubmitButton className="card flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-semibold text-rose-700 dark:text-rose-400">
          <LogOut size={18} /> Sair da conta
        </SubmitButton>
      </form>
    </>
  );
}
