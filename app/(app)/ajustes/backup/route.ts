import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { today } from "@/lib/format";

const TABLES = ["accounts", "cards", "categories", "transactions", "recurrences", "budgets", "goals", "investments", "debts", "category_rules", "user_settings", "net_worth_snapshots"];

/** Baixa todos os dados do usuário em um arquivo JSON */
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") return NextResponse.redirect(new URL("/login/mfa", request.url));

  const out: Record<string, unknown> = { app: "financas-pessoais", exported_at: new Date().toISOString(), email: user.email };
  for (const t of TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const { data } = await supabase.from(t).select("*").range(from, from + 999);
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    out[t] = rows;
  }
  return new NextResponse(JSON.stringify(out, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="financas-backup-${today()}.json"`,
    },
  });
}
