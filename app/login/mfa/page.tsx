import { verifyMfaLogin, signOut } from "@/app/actions";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Verificação em 2 etapas" };

export default async function MfaPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <span className="n mx-auto mb-4 grid h-14 w-14 place-items-center rounded-[18px] bg-ink text-lg font-extrabold text-emerald-400">R$</span>
          <h1 className="text-xl font-semibold">Verificação em 2 etapas</h1>
          <p className="muted text-sm">Digite o código de 6 dígitos do seu app autenticador.</p>
        </div>
        <form action={verifyMfaLogin} className="card space-y-3">
          <input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9 ]{6,7}"
            className="input text-center text-2xl tracking-[0.4em]" autoFocus required />
          {sp.erro && <p className="neg text-sm">{sp.erro}</p>}
          <SubmitButton className="btn w-full">Confirmar</SubmitButton>
        </form>
        <form action={signOut} className="mt-4 text-center">
          <SubmitButton className="btn-ghost">Entrar com outra conta</SubmitButton>
        </form>
      </div>
    </main>
  );
}
