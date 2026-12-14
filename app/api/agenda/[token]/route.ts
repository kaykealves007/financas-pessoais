import { NextResponse } from "next/server";
import { buildCalendar, type AgendaItem } from "@/lib/ics";
import { E2E_MODE } from "@/lib/supabase/testdb";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Feed = { days: number; items: AgendaItem[] } | null;

async function loadFeed(token: string): Promise<Feed> {
  if (E2E_MODE) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("agenda_feed", { p_token: token });
    return data as Feed;
  }
  // Link público de agenda: chama a função do banco com a chave pública (sem sessão)
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/agenda_feed`, {
    method: "POST",
    headers: {
      apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      Authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_token: token }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`agenda_feed ${res.status}`);
  return (await res.json()) as Feed;
}

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/i, "");
  if (!UUID.test(token)) return new NextResponse("Não encontrado", { status: 404 });

  let feed: Feed;
  try {
    feed = await loadFeed(token);
  } catch {
    return new NextResponse("Agenda indisponível no momento", { status: 503 });
  }
  if (!feed) return new NextResponse("Link de agenda inválido ou desativado", { status: 404 });

  const baseUrl = new URL(request.url).origin;
  const body = buildCalendar(feed.items ?? [], { baseUrl, alertDays: feed.days ?? 3 });
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="financas-vencimentos.ics"',
      "Cache-Control": "private, max-age=900",
      "X-Robots-Tag": "noindex",
    },
  });
}
