import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { E2E_MODE, createTestClient } from "./testdb";

type CookieStore = Awaited<ReturnType<typeof cookies>>;

function supabaseFor(cookieStore: CookieStore) {
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // chamado a partir de Server Component: o middleware renova a sessão
        }
      },
    },
  });
}

export type DB = ReturnType<typeof supabaseFor>;

export async function createClient(): Promise<DB> {
  const cookieStore = await cookies();
  if (E2E_MODE) {
    // Só nos testes de ponta a ponta (E2E_MOCK=1, nunca na Vercel): banco em memória
    return createTestClient({
      logged: cookieStore.has("e2e-auth"),
      set: (on) => {
        try {
          if (on) cookieStore.set("e2e-auth", "1", { path: "/", httpOnly: true, sameSite: "lax" });
          else cookieStore.delete("e2e-auth");
        } catch {}
      },
    }) as unknown as DB;
  }
  return supabaseFor(cookieStore);
}

/** Garante usuário logado; redireciona para /login caso contrário */
export async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  // Quem ativou a verificação em 2 etapas precisa informar o código
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") redirect("/login/mfa");
  return { supabase, user };
}
