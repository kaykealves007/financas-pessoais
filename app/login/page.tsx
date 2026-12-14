import Link from "next/link";
import { signIn, signInWithGoogle, signUp } from "@/app/actions";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const cadastro = sp.modo === "cadastro";
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <span className="n mx-auto mb-4 grid h-14 w-14 place-items-center rounded-[18px] bg-ink text-lg font-extrabold text-emerald-400">R$</span>
          <h1 className="text-xl font-semibold">Finanças Pessoais</h1>
          <p className="muted text-sm">{cadastro ? "Crie sua conta" : "Entre para continuar"}</p>
        </div>
        <form action={cadastro ? signUp : signIn} className="card space-y-3">
          <label className="block">
            <span className="label">E-mail</span>
            <input name="email" type="email" autoComplete="email" className="input" required />
          </label>
          <label className="block">
            <span className="label">Senha</span>
            <input name="password" type="password" minLength={6} autoComplete={cadastro ? "new-password" : "current-password"} className="input" required />
          </label>
          {sp.erro && <p className="neg text-sm">{sp.erro}</p>}
          {sp.aviso && <p className="pos text-sm">{sp.aviso}</p>}
          <SubmitButton className="btn w-full" pendingText={cadastro ? "Criando conta..." : "Entrando..."}>
            {cadastro ? "Criar conta" : "Entrar"}
          </SubmitButton>
        </form>
        {process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "1" && (
          <form action={signInWithGoogle} className="mt-3">
            <div className="muted mb-3 flex items-center gap-3 text-xs"><span className="h-px flex-1 bg-current opacity-20" />ou<span className="h-px flex-1 bg-current opacity-20" /></div>
            <SubmitButton className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line bg-white text-[15px] font-semibold text-ink dark:border-slate-700 dark:bg-[#12161d] dark:text-slate-100" pendingText="Abrindo o Google...">
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
              Continuar com Google
            </SubmitButton>
          </form>
        )}
        <p className="muted mt-4 text-center text-sm">
          {cadastro ? "Já tem conta? " : "Primeiro acesso? "}
          <Link href={cadastro ? "/login" : "/login?modo=cadastro"} className="font-medium text-emerald-600">
            {cadastro ? "Entrar" : "Criar conta"}
          </Link>
        </p>
      </div>
    </main>
  );
}
