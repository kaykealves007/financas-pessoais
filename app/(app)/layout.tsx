import { LogOut } from "lucide-react";
import { signOut } from "@/app/actions";
import { HideValues } from "@/components/HideValues";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UndoToast } from "@/components/UndoToast";
import { cookies } from "next/headers";
import { BottomNav, MobileExtras, SideNav } from "@/components/Nav";
import { QuickAdd } from "@/components/QuickAdd";
import { getAccounts, getCards, getCategories, getRecent } from "@/lib/data";
import { today } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/SubmitButton";

export const dynamic = "force-dynamic";

function Logo() {
  return (
    <span className="n grid h-10 w-10 place-items-center rounded-[14px] bg-ink text-sm font-extrabold text-emerald-400 dark:bg-white dark:text-emerald-600">R$</span>
  );
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user } = await requireUser();
  const undoRaw = (await cookies()).get("desfazer")?.value;
  let undo: { id: string; label: string } | null = null;
  try { undo = undoRaw ? JSON.parse(undoRaw) : null; } catch {}
  const [accounts, cards, categories, recent] = await Promise.all([
    getAccounts(supabase), getCards(supabase), getCategories(supabase), getRecent(supabase),
  ]);
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl gap-8 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] md:px-8 md:pt-8">
      <aside className="hidden md:block">
        <div className="sticky top-8">
          <p className="mb-8 flex items-center gap-3 px-2 text-lg font-extrabold">
            <Logo /> <span className="n">Finanças</span>
          </p>
          <SideNav />
          <div className="mt-8 flex items-center gap-2 px-2">
            <HideValues />
            <ThemeToggle />
            <form action={signOut}>
              <SubmitButton className="icon-btn" aria-label="Sair"><LogOut size={18} /></SubmitButton>
            </form>
          </div>
          <p className="muted mt-3 truncate px-2 text-xs">{user.email}</p>
        </div>
      </aside>
      <div className="min-w-0 flex-1 pb-32 md:pb-12">
        <div className="no-print mb-4 flex items-center gap-2 md:hidden">
          <Logo />
          <span className="n flex-1 text-lg font-extrabold">Finanças</span>
          <HideValues />
          <ThemeToggle />
          <MobileExtras />
        </div>
        {children}
      </div>
      <QuickAdd accounts={accounts} cards={cards} categories={categories} recent={recent} today={today()} />
      <UndoToast undo={undo} />
      <BottomNav />
    </div>
  );
}
