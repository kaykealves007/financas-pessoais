# Guia de instalação — Finanças Pessoais

Backend: **Supabase** (PostgreSQL + Auth). Frontend: Next.js 15, Tailwind CSS 4, Shadcn/UI, Recharts.
Tempo estimado: 10 a 15 minutos.

## 1. Criar o projeto no Supabase
1. Acesse [supabase.com](https://supabase.com) → **New project**. Região sugerida: **South America (São Paulo)**.
2. Guarde a senha do banco num gerenciador de senhas.

## 2. Criar as tabelas (na ordem)
Em **SQL Editor → New query**, cole e execute **um arquivo por vez**:

| Ordem | Arquivo | O que cria |
|---|---|---|
| 1 | `supabase/migrations/0001_init.sql` | Contas, cartões, categorias, lançamentos, recorrências, orçamentos, metas, investimentos, dívidas, views de saldo e fatura, segurança por usuário (RLS) e dados iniciais de cada novo usuário |
| 2 | `supabase/migrations/0002_melhorias.sql` | Importação de extrato, regras de categoria, metas ligadas a contas, cotações, preferências de alerta, bloqueio de referência a dados de outro usuário |
| 3 | `supabase/migrations/0003_prompt_completo.sql` | Saldo consolidado, tags, bandeira do cartão, modo demonstração, histórico do patrimônio |
| 4 | `supabase/migrations/0004_estorno_icones_lixeira.sql` | Estorno/crédito no cartão, ícones de contas e categorias, lixeira para “Desfazer” |

Cada usuário só enxerga as próprias linhas: todas as tabelas têm RLS com `user_id = auth.uid()`.

### Tabelas principais
| Tabela | Campos de destaque |
|---|---|
| `accounts` | `name`, `type` (corrente, poupança, carteira, investimento, outro), `initial_balance`, `color`, `include_in_total` |
| `cards` | `name`, `credit_limit`, `closing_day`, `due_day`, `brand`, `color`, `pay_account_id` |
| `categories` | `name`, `kind` (receita/despesa), `color` — o limite mensal fica em `budgets` |
| `transactions` | `description`, `amount`, `kind` (receita, despesa, transferencia, pagamento_fatura), `date`, `paid`, `account_id`, `to_account_id`, `card_id`, `invoice_month`, `category_id`, `installment_number/total`, `installment_group`, `recurrence_id`, `tags`, `notes` |
| `recurrences` | modelo dos lançamentos fixos (mensal, semanal, anual) |
| `goals` | `name`, `target_amount`, `current_amount`, `deadline`, `account_id`, `color` |

## 3. Autenticação
- **Authentication → Sign In / Providers → Email**: para uso pessoal você pode desligar *Confirm email*.
  Se deixar ligado, em **Authentication → URL Configuration** adicione `https://SEU-DOMINIO/auth/callback` (e `http://localhost:3000/auth/callback` para testar).
- **Authentication → Multi-Factor**: deixe **TOTP** habilitado para a verificação em 2 etapas (ativada em *Ajustes* no app).

## 4. Variáveis de ambiente
Copie `.env.example` para `.env.local`:

| Variável | Onde achar | Obrigatória |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API → Project URL | Sim |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project Settings → API → anon / publishable key | Sim |
| `BRAPI_TOKEN` | token grátis em brapi.dev (cotações de ações/FIIs) | Não |
| `NEXT_PUBLIC_SENTRY_DSN` / `SENTRY_DSN` | sentry.io → projeto → Client Keys | Não |

## 5. Rodar
```bash
npm install
npm run dev
```
Abra http://localhost:3000, crie sua conta. As categorias padrão e a conta “Carteira” são criadas sozinhas.

## 6. Testes automáticos
```bash
npm test          # 44 testes de regras e do banco (Postgres em memória), ~3 s
npm run test:e2e  # 16 testes de ponta a ponta no navegador (celular e computador), ~1 min
```
- `npm test`: fatura, parcelas, recorrências, datas, OFX/CSV, categorização, dívidas e, num Postgres em memória,
  todas as migrações, saldos, faturas, estornos e o isolamento entre usuários.
- `npm run test:e2e`: um robô usa o app de verdade — login, primeiro acesso, conta, cartão, compra em 3x, fatura certa
  e paga, conta pendente, excluir e desfazer, importar CSV sem duplicar, regra aprendida, orçamento estourado, olho,
  tema escuro, exportar CSV, todas as telas sem erro e sem estourar a largura do celular, e sair.
  Na primeira vez: `npx playwright install chromium`.
  Ele sobe o app com `E2E_MOCK=1`, que troca o Supabase por um banco de teste em memória. Esse modo **nunca** liga
  na Vercel, e sem a variável o endereço de teste responde 404 e um cookie falso não entra.

### Verificação automática no GitHub (CI)
O arquivo `.github/workflows/ci.yml` roda, a cada push e pull request: checagem de tipos, `npm test`, build e os testes
de ponta a ponta. Se algo falhar, o relatório com prints fica nos artefatos da execução. Não precisa configurar nada.

### Monitoramento de erros (Sentry, opcional)
1. Crie um projeto Next.js em [sentry.io](https://sentry.io) e copie o DSN.
2. Na Vercel, adicione `NEXT_PUBLIC_SENTRY_DSN` e `SENTRY_DSN` com esse valor.
3. Pronto: erros no servidor e no celular chegam ao Sentry. Sem o DSN, nada é enviado.
   Cookies, cabeçalhos, dados de formulário e e-mail são removidos antes do envio.

## 7. Dados de teste (modo demonstração)
Em **Ajustes → Modo demonstração → Carregar dados de demonstração**: cria contas, um cartão e 3 meses de movimentações
(salário, contas fixas, mercado, iFood, Uber, compra em 6x, faturas pagas, uma meta). Tudo fica marcado como demo e
sai com **Apagar dados de demonstração**, sem tocar nos seus dados.

## 8. Publicar
1. Suba o código para o GitHub e importe na [Vercel](https://vercel.com).
2. Adicione as variáveis do passo 4 e faça o deploy.
3. No celular, abra o site → **Adicionar à tela inicial** (funciona como app).

## 9. Alertas por e-mail (opcional)
Veja a seção “Alertas por e-mail” no `README.md` (Resend + Edge Function `alertas` + agendamento diário).

## Problemas comuns
- **“Conta inválida” / “Categoria inválida”** ao salvar: a conta ou categoria não é sua (ou foi apagada).
- **Saldo não bate com o banco**: em *Contas*, abra a conta e use “Corrigir saldo atual para”.
- **Fatura no mês errado**: confira o dia de fechamento do cartão. Compras no dia do fechamento ou depois vão para a fatura seguinte.
