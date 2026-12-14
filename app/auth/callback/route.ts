import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Volta do link de confirmação de e-mail ou do login com Google: inicia a sessão
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Se a conta tem verificação em 2 etapas, pede o código antes de entrar
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      const destino = aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2" ? "/login/mfa" : "/";
      return NextResponse.redirect(`${origin}${destino}`);
    }
  }
  const cancelado = searchParams.get("error") === "access_denied";
  const msg = cancelado ? "Login com Google cancelado." : searchParams.get("error") ? "Não foi possível entrar com o Google." : "Link inválido ou expirado.";
  return NextResponse.redirect(`${origin}/login?erro=${encodeURIComponent(msg)}`);
}
