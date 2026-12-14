/** Converte erros do Supabase Auth em mensagens claras em português */
export function authErrorMessage(err: { code?: string; message?: string } | null | undefined): string {
  const code = err?.code ?? "";
  const msg = (err?.message ?? "").toLowerCase();
  if (code === "user_already_exists" || msg.includes("already registered"))
    return "Esse e-mail já tem conta. Entre com sua senha.";
  if (code === "invalid_credentials" || msg.includes("invalid login credentials")) return "E-mail ou senha inválidos.";
  if (code === "email_not_confirmed") return "Confirme seu e-mail pelo link enviado antes de entrar.";
  if (code === "weak_password" || msg.includes("password should be")) return "Senha fraca: use pelo menos 6 caracteres.";
  if (code === "email_address_invalid" || msg.includes("invalid format")) return "E-mail inválido.";
  if (code.startsWith("over_") || msg.includes("rate limit")) return "Muitas tentativas seguidas. Espere um minuto e tente de novo.";
  if (code === "signup_disabled") return "Novos cadastros estão desativados.";
  return "Não foi possível concluir agora. Tente de novo.";
}
