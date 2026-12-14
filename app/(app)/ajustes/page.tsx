import { ShieldCheck } from "lucide-react";
import { deleteAllData, saveSettings, unenrollMfa } from "@/app/actions";
import { Download } from "lucide-react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { DemoControls } from "@/components/DemoControls";
import { MfaSetup } from "@/components/MfaSetup";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Field, PageHeader, Section } from "@/components/kit";
import { requireUser } from "@/lib/supabase/server";

export const metadata = { title: "Ajustes" };

export default async function Ajustes() {
  const { supabase, user } = await requireUser();
  const [{ data: factors }, { data: settings }, { count: demoCount }] = await Promise.all([
    supabase.auth.mfa.listFactors(),
    supabase.from("user_settings").select("*").maybeSingle(),
    supabase.from("accounts").select("id", { count: "exact", head: true }).eq("demo", true),
  ]);
  const verified = (factors?.totp ?? []).filter((f) => f.status === "verified");

  return (
    <>
      <PageHeader title="Ajustes" subtitle={user.email ?? undefined} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Verificação em 2 etapas">
          {verified.length > 0 ? (
            <div className="space-y-3">
              <p className="pos flex items-center gap-2 text-sm font-medium"><ShieldCheck size={18} /> Ativada. O login pede o código do app autenticador.</p>
              {verified.map((f) => (
                <form key={f.id} action={unenrollMfa}>
                  <input type="hidden" name="id" value={f.id} />
                  <ConfirmButton className="btn-soft" confirm="Desativar mesmo?">Desativar</ConfirmButton>
                </form>
              ))}
            </div>
          ) : (
            <>
              <p className="muted mb-3 text-sm">Além da senha, o login passa a pedir um código do celular. Recomendado para dados financeiros.</p>
              <MfaSetup />
            </>
          )}
        </Section>

        <Section title="Alertas por e-mail">
          <form action={saveSettings} className="space-y-3">
            <label className="flex items-center justify-between gap-4 text-sm">
              Receber resumo diário de contas a vencer e orçamentos estourados
              <Switch name="alert_email" defaultChecked={settings?.alert_email ?? true} />
            </label>
            <Field label="Avisar com quantos dias de antecedência">
              <input name="alert_days" type="number" min={1} max={15} defaultValue={settings?.alert_days ?? 3} className="input max-w-28" />
            </Field>
            <Button>Salvar</Button>
            <p className="muted text-xs">O envio diário depende da função de alertas estar publicada no Supabase (veja o README).</p>
          </form>
        </Section>
        <Section title="Modo demonstração" className="lg:col-span-2">
          <DemoControls loaded={!!demoCount} />
        </Section>

        <Section title="Seus dados">
          <p className="muted mb-3 text-sm">Baixe uma cópia completa (contas, cartões, lançamentos, metas, investimentos e ajustes) em um arquivo JSON.</p>
          <Button asChild variant="dark"><a href="/ajustes/backup"><Download size={16} /> Baixar backup</a></Button>
        </Section>

        <Section title="Apagar todos os dados">
          <form action={deleteAllData} className="space-y-3">
            <p className="muted text-sm">Apaga lançamentos, contas, cartões, metas, investimentos, dívidas e orçamentos. Seu login e suas categorias continuam. Não dá para desfazer: baixe o backup antes.</p>
            <Field label="Digite APAGAR para confirmar">
              <input name="confirm" autoComplete="off" className="input" placeholder="APAGAR" />
            </Field>
            <Button variant="destructive">Apagar tudo</Button>
          </form>
        </Section>
      </div>
    </>
  );
}
