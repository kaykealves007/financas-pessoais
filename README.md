# Finanças Pessoais

> Instalação passo a passo: veja **SETUP.md**.

Sistema financeiro pessoal em **Next.js 15 + Supabase (PostgreSQL)**, com Tailwind CSS, Shadcn/UI e Recharts, feito primeiro para o celular e instalável como app (PWA).

## O que tem

| Módulo | Recursos |
|---|---|
| **Início** | Saldo em contas, resultado do mês, patrimônio líquido, contas a pagar/receber (próximos 15 dias e atrasadas), faturas abertas, receitas x despesas (6 meses), gastos por categoria, orçamento, metas, carteira |
| **Lançamentos** | Receita, despesa, transferência; parcelamento em até 48x; filtros por mês, busca, conta/cartão, categoria e pendentes; marcar como pago; editar e excluir (uma parcela ou todas) |
| **Contas e cartões** | Contas com saldo calculado, ajuste de saldo, arquivar; cartões com fechamento/vencimento, limite usado/disponível, fatura por mês, pagamento total ou parcial |
| **Planejar** | Orçamento mensal por categoria com alerta de estouro; metas com prazo, aportes/retiradas e quanto guardar por mês |
| **Recorrências** | Salário, aluguel, assinaturas (semanal, mensal, anual), em conta ou cartão; lançadas sozinhas até o fim do próximo mês |
| **Patrimônio** | Investimentos por tipo (renda fixa, Tesouro, ações, FIIs, cripto, previdência), rentabilidade, aportes; dívidas/financiamentos com parcelas, juros e data de quitação |
| **Categorias e regras** | 17 categorias criadas no cadastro; regras como “ifood” → Alimentação |
| **Importar extrato** | OFX ou CSV de banco/cartão (Nubank, Itaú, Inter...), prévia antes de importar, categorização automática, ignora o que já foi importado |
| **Relatórios** | Visão do ano, resumo mês a mês, despesas por categoria x mês, 10 maiores gastos, exportação para Excel (com fórmulas) e PDF |
| **Lançamento rápido** | Botão “+” em todas as telas; ao digitar uma descrição já usada, preenche categoria, conta e valor; duplicar lançamento |
| **Saldo previsto e alertas** | Quanto sobra até o fim do mês (pendências + faturas); painel de atenção com contas atrasadas, faturas e orçamentos estourados; resumo diário por e-mail |
| **Cotações** | Ações, FIIs, ETFs (brapi.dev) e cripto (CoinGecko) atualizados com um toque |
| **Dívidas** | Simulador de quitação e antecipação com desconto de juros |
| **Lançamentos avançados** | Parcelamento (1/10, 2/10…), “repetir todo mês”, editar/excluir só esta ou esta e as próximas, tags, filtros por período, conta, cartão, categoria, status e texto/tag, exportação CSV e PDF |
| **Cartões** | Fatura certa pelo dia de fechamento, bandeira, limite usado/disponível, pagar fatura marca as compras como pagas |
| **Tema e privacidade** | Claro, escuro ou igual ao aparelho; olho para borrar valores |
| **Gráficos** | Rosca de gastos, fluxo de caixa de 6 meses e evolução do patrimônio (Recharts) |
| **Estorno no cartão** | Crédito/estorno abate a fatura, o limite e o gasto da categoria (não conta como receita) |
| **Desfazer e lixeira** | Excluiu sem querer? “Desfazer” por alguns segundos; a lixeira guarda por 7 dias |
| **Primeiro acesso** | Passo a passo no Início até ter contas, cartões, lançamentos e orçamento |
| **Fora do normal** | Avisa quando uma categoria passa 30% da média dos 3 meses anteriores |
| **IR** | Soma de Saúde, Educação e tag #ir no ano (referência para o contador) |
| **Seus dados** | Backup completo em JSON e “apagar todos os dados” |
| **Testes** | `npm test`: 44 testes de regras e do banco · `npm run test:e2e`: 16 testes de ponta a ponta no navegador |
| **Qualidade** | CI no GitHub (tipos, testes, build, ponta a ponta) e monitoramento de erros com Sentry (opcional) |
| **Modo demonstração** | 3 meses de dados de teste, removíveis com um toque |
| **Segurança** | Verificação em 2 etapas (app autenticador), confirmação antes de excluir, banco recusa referência a conta/cartão/categoria de outro usuário |

**Regras de cartão:** compras no dia do fechamento ou depois vão para a fatura seguinte. Parcelas caem nas faturas seguintes automaticamente. Pagamento de fatura sai da conta mas **não** conta como despesa (a despesa já foi contada na compra).

**Segurança:** Row Level Security em todas as tabelas, então cada usuário só acessa os próprios dados.

## Como colocar no ar (cerca de 10 minutos)

1. **Supabase:** crie um projeto em [supabase.com](https://supabase.com).
2. No **SQL Editor**, execute na ordem os arquivos de `supabase/migrations` (0001 a 0004).
3. Em **Authentication → Sign In / Providers → Email**, para uso pessoal você pode desligar *Confirm email*. Se mantiver ligado, adicione `https://SEU-DOMINIO/auth/callback` em **Authentication → URL Configuration → Redirect URLs**.
4. Copie `.env.example` para `.env.local` e preencha com a URL e a chave *anon/publishable* (em **Project Settings → API**).
5. Rode localmente:
   ```bash
   npm install
   npm run dev
   ```
   Abra http://localhost:3000, crie sua conta e pronto.
6. **Deploy na Vercel:** importe o repositório, adicione as duas variáveis de ambiente e faça o deploy.
7. No celular, abra o site e use **Adicionar à tela inicial** para usar como app.

### Opcionais

- **Verificação em 2 etapas:** em **Authentication → Multi-Factor**, deixe **TOTP** habilitado (já vem ligado). Ative em *Ajustes* dentro do app.
- **Cotações de ações/FIIs:** algumas ações funcionam sem chave; para todas, crie um token grátis em [brapi.dev](https://brapi.dev) e adicione `BRAPI_TOKEN` nas variáveis de ambiente. Cripto não precisa de chave.
- **Alertas por e-mail** (resumo diário):
  1. Crie uma conta em [resend.com](https://resend.com) e verifique um domínio de envio.
  2. Publique a função: `supabase functions deploy alertas --no-verify-jwt`
  3. Defina os segredos: `supabase secrets set RESEND_API_KEY=... ALERT_FROM="Finanças <alertas@seudominio.com>" APP_URL=https://seu-app.vercel.app`
  4. Agende para todo dia às 8h (horário de Brasília) no SQL Editor (precisa das extensões `pg_cron` e `pg_net`, em *Database → Extensions*):
     ```sql
     select cron.schedule('alertas-diarios', '0 11 * * *', $$
       select net.http_post(url := 'https://SEU-PROJETO.supabase.co/functions/v1/alertas',
                            headers := '{"Authorization": "Bearer SUA-CHAVE-ANON"}'::jsonb);
     $$);
     ```

## Estrutura

```
app/
  (app)/            telas autenticadas (início, lançamentos, contas, planejamento, recorrências, patrimônio, categorias)
  actions.ts        todas as gravações (Server Actions)
  login/            entrar / criar conta
  auth/callback/    confirmação de e-mail
components/         navegação, gráficos (SVG puro), formulário de lançamento, UI
lib/
  finance.ts        regras: fatura do cartão, parcelas, recorrências, dívidas, antecipação
  importers.ts      leitura de OFX/CSV e categorização automática
  insights.ts       saldo previsto e alertas
  report.ts         relatório anual
  data.ts           consultas e geração automática de recorrências
  format.ts         moeda BRL, datas (fuso America/Sao_Paulo)
supabase/migrations/0001_init.sql      tabelas, views, RLS e dados iniciais
supabase/migrations/0002_melhorias.sql importação, regras, metas com conta, cotações, alertas, checagem de propriedade
supabase/functions/alertas/            resumo diário por e-mail (Edge Function)
```

## Próximas evoluções sugeridas
- Anexar comprovantes (Supabase Storage)
- Notificações push no celular
- Open Finance para importar extratos sem arquivo
