import { Importer } from "@/components/Importer";
import { PageHeader } from "@/components/kit";
import { getAccounts, getCards, getCategories } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";
import type { CategoryRule } from "@/lib/types";

export const metadata = { title: "Importar extrato" };

export default async function Importar() {
  const { supabase } = await requireUser();
  const [accounts, cards, categories, { data: rules }] = await Promise.all([
    getAccounts(supabase),
    getCards(supabase),
    getCategories(supabase),
    supabase.from("category_rules").select("*"),
  ]);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Importar extrato" subtitle="OFX ou CSV, com categorização automática" />
      <Importer accounts={accounts} cards={cards} categories={categories} rules={(rules ?? []) as CategoryRule[]} />
    </div>
  );
}
