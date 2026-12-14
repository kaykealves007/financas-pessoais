import { NextResponse } from "next/server";
import { E2E_MODE, resetTestDB } from "@/lib/supabase/testdb";

/** Zera o banco em memória. Só existe nos testes de ponta a ponta. */
export async function POST() {
  if (!E2E_MODE) return new NextResponse("Not found", { status: 404 });
  resetTestDB();
  const res = NextResponse.json({ ok: true });
  res.cookies.delete("e2e-auth");
  return res;
}
