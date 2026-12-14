// Supabase Edge Function: resumo diário por e-mail
// Contas a vencer/atrasadas, faturas de cartão e orçamentos estourados.
// Segredos necessários: RESEND_API_KEY, ALERT_FROM (ex.: "Finanças <alertas@seudominio.com>")
// Opcional: APP_URL (link no e-mail). SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem nas funções.
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const brl = (n: number) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const iso = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
const addDays = (s: string, n: number) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const br = (s: string) => s.split("-").reverse().slice(0, 2).join("/");
const dueDate = (month: string, day: number) => {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month.slice(0, 7)}-${String(Math.min(day, last)).padStart(2, "0")}`;
};

Deno.serve(async () => {
  const today = iso(new Date());
  const monthStart = today.slice(0, 8) + "01";
  const { data: users } = await db.auth.admin.listUsers({ perPage: 1000 });
  const { data: settings } = await db.from("user_settings").select("*");
  let sent = 0;

  for (const u of users?.users ?? []) {
    const pref = settings?.find((s) => s.user_id === u.id);
    if (!u.email || pref?.alert_email === false) continue;
    const limit = addDays(today, pref?.alert_days ?? 3);
    const lines: string[] = [];

    const { data: bills } = await db.from("transactions").select("description, amount, date")
      .eq("user_id", u.id).eq("paid", false).eq("kind", "despesa").is("card_id", null).lte("date", limit).order("date");
    for (const b of bills ?? [])
      lines.push(`${b.date < today ? "🔴 Atrasada" : "🟡 Vence " + br(b.date)}: ${b.description} — ${brl(b.amount)}`);

    const { data: cards } = await db.from("cards").select("id, name, due_day").eq("user_id", u.id).eq("archived", false);
    if (cards?.length) {
      const { data: inv } = await db.from("card_invoices").select("*").in("card_id", cards.map((c) => c.id))
        .gte("invoice_month", addDays(monthStart, -40).slice(0, 8) + "01").lte("invoice_month", limit.slice(0, 8) + "01");
      for (const i of inv ?? []) {
        const c = cards.find((c) => c.id === i.card_id)!;
        const due = dueDate(i.invoice_month, c.due_day);
        const rest = Number(i.total) - Number(i.paid);
        if (rest > 0.009 && due <= limit && due >= addDays(today, -40))
          lines.push(`${due < today ? "🔴 Fatura atrasada" : "💳 Fatura vence " + br(due)}: ${c.name} — ${brl(rest)}`);
      }
    }

    const [{ data: budgets }, { data: spent }, { data: cats }] = await Promise.all([
      db.from("budgets").select("category_id, amount").eq("user_id", u.id),
      db.from("transactions").select("category_id, amount").eq("user_id", u.id).eq("kind", "despesa").gte("date", monthStart).lte("date", today),
      db.from("categories").select("id, name").eq("user_id", u.id),
    ]);
    for (const b of budgets ?? []) {
      const s = (spent ?? []).filter((t) => t.category_id === b.category_id).reduce((a, t) => a + Number(t.amount), 0);
      if (s > Number(b.amount))
        lines.push(`📊 Orçamento estourado: ${cats?.find((c) => c.id === b.category_id)?.name} — ${brl(s)} de ${brl(b.amount)}`);
    }

    if (!lines.length) continue;
    const url = Deno.env.get("APP_URL") ?? "";
    const html = `<div style="font-family:system-ui,sans-serif;max-width:520px">
      <h2 style="color:#059669;margin:0 0 12px">Finanças — resumo de ${br(today)}</h2>
      <ul style="padding-left:18px;line-height:1.7">${lines.map((l) => `<li>${l.replace(/</g, "&lt;")}</li>`).join("")}</ul>
      ${url ? `<p><a href="${url}" style="background:#059669;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none">Abrir o app</a></p>` : ""}
    </div>`;
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: Deno.env.get("ALERT_FROM"), to: u.email, subject: `Finanças: ${lines.length} aviso(s) para hoje`, html }),
    });
    if (r.ok) sent++;
  }
  return new Response(JSON.stringify({ sent }), { headers: { "Content-Type": "application/json" } });
});
