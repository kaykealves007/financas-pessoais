import Link from "next/link";
import { signIn, signUp } from "@/app/actions";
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
