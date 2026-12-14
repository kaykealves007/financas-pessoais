import { headers } from "next/headers";
import { CalendarPlus, ShieldCheck } from "lucide-react";
import { deleteAllData, saveSettings, setAgenda, unenrollMfa } from "@/app/actions";
import { CopyButton, NotifyToggle } from "@/components/Reminders";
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
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const token = (settings?.calendar_token as string | null | undefined) ?? null;
  const feedUrl = token ? `${proto}://${host}/api/agenda/${token}.ics` : null;
  const webcal = feedUrl?.replace(/^https?:/, "webcal:");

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

        <Section title="Lembretes de vencimento" className="lg:col-span-2">
          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-3">
              <h3 className="text-sm font-semibold">1. Quando avisar</h3>
              <form action={saveSettings} className="flex items-end gap-2">
                <Field label="Dias de antecedência">
                  <input name="alert_days" type="number" min={1} max={15} defaultValue={settings?.alert_days ?? 3} className="input max-w-28" />
                </Field>
                <Button>Salvar</Button>
              </form>
              <h3 className="pt-2 text-sm font-semibold">2. Aviso no celular ao abrir o app</h3>
              <NotifyToggle />
              <p className="muted text-xs">Mostra as contas e faturas que vencem nos próximos dias, uma vez por dia.</p>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold">3. Agenda de vencimentos (avisa mesmo com o app fechado)</h3>
              {feedUrl ? (
                <>
                  <p className="muted text-sm">Assine no seu calendário: cada conta, fatura e parcela aparece no dia do vencimento, com alerta às 9h.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="dark" size="sm">
                      <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal!)}`} target="_blank" rel="noreferrer"><CalendarPlus size={16} /> Google Agenda</a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={webcal}><CalendarPlus size={16} /> iPhone / Outlook</a>
                    </Button>
                    <CopyButton text={feedUrl} />
                  </div>
                  <p className="muted text-xs">
                    O link é secreto: quem tiver ele vê suas datas e valores a vencer. No Google Agenda, os alertas seguem o padrão da agenda
                    (ajuste em Configurações → Finanças · Vencimentos → Notificações).
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <form action={setAgenda}>
                      <input type="hidden" name="op" value="trocar" />
                      <ConfirmButton className="btn-ghost" confirm="Gerar novo link? O antigo para de funcionar.">Gerar novo link</ConfirmButton>
                    </form>
                    <form action={setAgenda}>
                      <input type="hidden" name="op" value="desligar" />
                      <ConfirmButton className="btn-ghost" confirm="Desligar a agenda?">Desligar agenda</ConfirmButton>
                    </form>
                  </div>
                </>
              ) : (
                <form action={setAgenda} className="space-y-3">
                  <p className="muted text-sm">Cria um link para o Google Agenda ou o Calendário do iPhone mostrar seus vencimentos e te avisar.</p>
                  <input type="hidden" name="op" value="ligar" />
                  <Button variant="dark"><CalendarPlus size={16} /> Criar agenda de vencimentos</Button>
                </form>
              )}
            </div>
          </div>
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
