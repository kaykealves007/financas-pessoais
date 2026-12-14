export type Kind = "receita" | "despesa" | "transferencia" | "pagamento_fatura";

export type Account = {
  id: string;
  name: string;
  type: "corrente" | "poupanca" | "carteira" | "investimento" | "outro";
  initial_balance: number;
  color: string;
  archived: boolean;
  balance: number;
  include_in_total: boolean;
  demo?: boolean;
  icon?: string | null;
};

export type Card = {
  id: string;
  name: string;
  credit_limit: number;
  closing_day: number;
  due_day: number;
  pay_account_id: string | null;
  color: string;
  archived: boolean;
  brand?: string | null;
};

export type Category = { id: string; name: string; kind: "receita" | "despesa"; color: string; icon?: string | null };

export type Tx = {
  id: string;
  description: string;
  amount: number;
  kind: Kind;
  date: string;
  account_id: string | null;
  to_account_id: string | null;
  card_id: string | null;
  invoice_month: string | null;
  category_id: string | null;
  paid: boolean;
  installment_group: string | null;
  installment_number: number | null;
  installment_total: number | null;
  recurrence_id: string | null;
  notes: string | null;
  external_id?: string | null;
  tags?: string[];
};

export type CategoryRule = { id: string; pattern: string; category_id: string };

export type Recurrence = {
  id: string;
  description: string;
  amount: number;
  kind: "receita" | "despesa";
  category_id: string | null;
  account_id: string | null;
  card_id: string | null;
  frequency: "semanal" | "mensal" | "anual";
  day: number;
  start_date: string;
  end_date: string | null;
  active: boolean;
  generated_until: string | null;
};

export type Budget = { id: string; category_id: string; amount: number };

export type Goal = {
  id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  deadline: string | null;
  color: string;
  account_id: string | null;
};

export type Investment = {
  id: string;
  name: string;
  type: "renda_fixa" | "tesouro" | "acoes" | "fii" | "cripto" | "previdencia" | "outro";
  institution: string | null;
  invested_amount: number;
  current_value: number;
  updated_at: string;
  ticker: string | null;
  quantity: number | null;
  price_updated_at: string | null;
};

export type Debt = {
  id: string;
  name: string;
  creditor: string | null;
  installment_amount: number;
  total_installments: number;
  paid_installments: number;
  interest_rate: number | null;
  first_due_date: string | null;
};

export const ACCOUNT_TYPES: Record<Account["type"], string> = {
  corrente: "Conta corrente",
  poupanca: "Poupança",
  carteira: "Carteira",
  investimento: "Conta investimento",
  outro: "Outra",
};

export const INVESTMENT_TYPES: Record<Investment["type"], string> = {
  renda_fixa: "Renda fixa",
  tesouro: "Tesouro Direto",
  acoes: "Ações",
  fii: "FIIs",
  cripto: "Cripto",
  previdencia: "Previdência",
  outro: "Outros",
};

export const INVESTMENT_COLORS: Record<Investment["type"], string> = {
  renda_fixa: "#059669",
  tesouro: "#0891b2",
  acoes: "#2563eb",
  fii: "#7c3aed",
  cripto: "#f59e0b",
  previdencia: "#db2777",
  outro: "#64748b",
};

export const CARD_BRANDS = ["Visa", "Mastercard", "Elo", "American Express", "Hipercard", "Outra"];

export const FREQ_LABEL: Record<Recurrence["frequency"], string> = {
  semanal: "Semanal",
  mensal: "Mensal",
  anual: "Anual",
};
