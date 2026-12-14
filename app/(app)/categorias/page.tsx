import { ConfirmButton } from "@/components/ConfirmButton";
import { Trash2 } from "lucide-react";
import { createCategory, createRule, deleteCategory, deleteRule } from "@/app/actions";
import { IconPicker } from "@/components/Icon";
import { AddPanel, Avatar, ColorSelect, Dot, Field, PageHeader, Section } from "@/components/kit";
import { getCategories } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Categorias" };

export default async function Categorias() {
  const { supabase } = await requireUser();
  const [categories, { data: rulesData }] = await Promise.all([
    getCategories(supabase),
    supabase.from("category_rules").select("*").order("pattern"),
  ]);
  const rules = (rulesData ?? []) as { id: string; pattern: string; category_id: string }[];
  const groups = [
    { kind: "despesa", title: "Despesas" },
    { kind: "receita", title: "Receitas" },
  ] as const;

  return (
    <>
      <PageHeader title="Categorias e regras" subtitle="Organize e categorize automaticamente" />
      <div className="grid gap-4 lg:grid-cols-3">
        {groups.map((g) => (
          <Section key={g.kind} title={g.title}>
            <ul className="space-y-1">
              {categories.filter((c) => c.kind === g.kind).map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-1.5 text-sm">
                  <Avatar text={c.name} color={c.color} icon={c.icon} />
                  <span className="flex-1">{c.name}</span>
                  <form action={deleteCategory}>
                    <input type="hidden" name="id" value={c.id} />
                    <ConfirmButton title="Excluir (os lançamentos ficam sem categoria)" confirm="Excluir?"><Trash2 size={13} /></ConfirmButton>
                  </form>
                </li>
              ))}
            </ul>
          </Section>
        ))}
        <AddPanel label="Nova categoria">
          <form action={createCategory} className="space-y-3">
            <Field label="Nome"><input name="name" className="input" required /></Field>
            <Field label="Tipo">
              <select name="kind" className="input"><option value="despesa">Despesa</option><option value="receita">Receita</option></select>
            </Field>
            <div><span className="label">Cor</span><ColorSelect /></div>
            <div><span className="label">Ícone</span><IconPicker defaultValue="ellipsis" /></div>
            <SubmitButton className="btn w-full">Criar categoria</SubmitButton>
          </form>
        </AddPanel>
      </div>

      <Section title={`Regras de categorização (${rules.length})`} className="mt-4">
        <p className="muted mb-3 text-xs">
          Na importação de extratos, se a descrição contiver o texto da regra, a categoria é aplicada sozinha.
          Ex.: “ifood” → Alimentação, “uber” → Transporte.
        </p>
        <form action={createRule} className="mb-4 flex flex-wrap gap-2">
          <input name="pattern" placeholder="Texto na descrição" className="input min-w-0 flex-1" required />
          <select name="category_id" className="input min-w-0 flex-1" required>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.kind})</option>)}
          </select>
          <SubmitButton className="btn">Adicionar</SubmitButton>
        </form>
        {rules.length === 0 ? (
          <p className="muted text-sm">Nenhuma regra ainda. Elas também são criadas quando você ajusta categorias ao importar.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {rules.map((r) => {
              const c = categories.find((c) => c.id === r.category_id);
              return (
                <li key={r.id} className="flex items-center gap-2 py-1.5 text-sm">
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">{r.pattern}</code>
                  <span className="muted">→</span>
                  <Dot color={c?.color ?? "#94a3b8"} />
                  <span className="flex-1">{c?.name ?? "—"}</span>
                  <form action={deleteRule}>
                    <input type="hidden" name="id" value={r.id} />
                    <ConfirmButton title="Excluir regra" confirm="Excluir?"><Trash2 size={13} /></ConfirmButton>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </>
  );
}
