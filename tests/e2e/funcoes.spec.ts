import { expect, test, type Page } from "@playwright/test";
import { entrar, hoje, novoLancamento, resetar } from "./helpers";

// Cobre as funções que o fluxo principal não passa: transferência, estorno, edição,
// recorrências, metas, investimentos, dívidas, demonstração, backup e lembretes.
test.describe.configure({ mode: "serial" });

async function novaConta(page: Page, nome: string, saldo: string) {
  await page.goto("/contas");
  const form = page.locator("details", { hasText: "Nova conta" });
  await form.locator("summary").click();
  await form.getByLabel("Nome").fill(nome);
  await form.getByLabel("Saldo atual (R$)").fill(saldo);
  await form.getByRole("button", { name: "Adicionar conta" }).click();
  await expect(page.getByRole("list").getByText(nome).first()).toBeVisible();
}

/** Saldo mostrado na linha da conta em /contas */
async function saldoDe(page: Page, nome: string) {
  await page.goto("/contas");
  return page.locator("li", { hasText: nome }).first();
}

test.describe("todas as funções", () => {
  let page: Page;
  const mes = () => hoje().slice(0, 7);

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage({ ...test.info().project.use });
    await resetar(page);
    await entrar(page);
  });
  test.afterAll(async () => page?.close());

  test("transferência entre contas move o saldo", async () => {
    await novaConta(page, "Corrente", "1.000,00");
    await novaConta(page, "Poupança", "0");
    await page.goto("/");
    const d = await novoLancamento(page);
    await d.getByRole("button", { name: "Transferir" }).click();
    // "Para" nunca começa igual a "De"
    const de = await d.getByRole("combobox", { name: "De", exact: true }).inputValue();
    expect(await d.getByRole("combobox", { name: "Para", exact: true }).inputValue()).not.toBe(de);
    await d.getByLabel("Valor (R$)").fill("300");
    await d.getByRole("combobox", { name: "De", exact: true }).selectOption({ label: "Corrente" });
    await d.getByRole("combobox", { name: "Para", exact: true }).selectOption({ label: "Poupança" });
    await d.getByRole("button", { name: "Salvar lançamento" }).click();
    await expect(d).toBeHidden();

    await expect((await saldoDe(page, "Corrente")).getByText("R$ 700,00")).toBeVisible();
    await expect((await saldoDe(page, "Poupança")).getByText("R$ 300,00")).toBeVisible();
  });

  test("estorno no cartão abate a fatura e não vira receita", async () => {
    await page.goto("/contas");
    const form = page.locator("details", { hasText: "Novo cartão" });
    await form.locator("summary").click();
    await form.getByLabel("Nome").fill("Visa Teste");
    await form.getByLabel("Limite (R$)").fill("3000");
    await form.getByLabel("Conta de pagamento").selectOption({ label: "Corrente" });
    await form.getByLabel("Dia do fechamento").fill("28");
    await form.getByLabel("Dia do vencimento").fill("5");
    await form.getByRole("button", { name: "Adicionar cartão" }).click();
    await expect(page.getByText("Visa Teste").first()).toBeVisible();

    await page.goto("/");
    let d = await novoLancamento(page);
    await d.getByLabel("Descrição").fill("Tênis");
    await d.getByLabel("Valor (R$)").fill("500");
    await d.getByLabel("Pagar com").selectOption({ label: "💳 Visa Teste" });
    await d.getByRole("button", { name: "Salvar lançamento" }).click();
    await expect(d).toBeHidden(); // fecha sozinho depois de salvar (se der erro, continua aberto)

    d = await novoLancamento(page);
    await d.getByRole("button", { name: "Receita" }).click();
    await d.getByLabel("Descrição").fill("Estorno tênis");
    await d.getByLabel("Valor (R$)").fill("100");
    await d.getByLabel("Entrar em").selectOption({ label: "💳 Visa Teste" });
    await d.getByRole("button", { name: "Salvar lançamento" }).click();
    await expect(d).toBeHidden(); // fecha sozinho depois de salvar (se der erro, continua aberto)

    await page.goto("/contas");
    await page.locator("li, section, article", { hasText: "Visa Teste" }).getByRole("link", { name: "Ver fatura" }).first().click();
    await expect(page.getByText("Estorno ·").first()).toBeVisible();
    await expect(page.getByText("R$ 400,00").first()).toBeVisible(); // 500 − 100

    // Receitas do mês não incluem o estorno
    await page.goto("/relatorios");
    const receitas = page.locator(".card", { hasText: "Receitas" }).first();
    await expect(receitas.locator("p.money").first()).toHaveText(/R\$\s0,00/);
  });

  test("edita um lançamento e duplica para hoje", async () => {
    await page.goto("/lancamentos?" + new URLSearchParams({ m: mes() }));
    await page.getByRole("link", { name: /Tênis/ }).first().click();
    await expect(page.getByRole("heading", { name: "Editar lançamento" })).toBeVisible();
    await page.getByLabel("Descrição").fill("Tênis corrida");
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await page.goto("/lancamentos?" + new URLSearchParams({ m: mes() }));
    await expect(page.getByRole("link", { name: /Tênis corrida/ }).first()).toBeVisible();

    await page.getByRole("link", { name: /Tênis corrida/ }).first().click();
    await page.getByRole("button", { name: "Duplicar para hoje" }).click();
    await page.goto("/lancamentos?" + new URLSearchParams({ m: mes() }));
    await expect(page.getByRole("link", { name: /Tênis corrida/ })).toHaveCount(2);
  });

  test("recorrência mensal gera lançamento pendente e pode ser pausada", async () => {
    await page.goto("/recorrencias");
    const form = page.locator("details", { hasText: "Nova recorrência" });
    await form.locator("summary").click();
    await form.getByLabel("Descrição").fill("Aluguel teste");
    await form.getByLabel("Valor (R$)").fill("1.500,00");
    await form.getByLabel("Conta ou cartão").selectOption({ label: "Corrente" });
    await form.getByLabel("Frequência").selectOption("mensal");
    await form.getByLabel("Dia do mês").fill("28");
    await form.getByLabel("Começa em").fill(`${mes()}-01`);
    await form.getByRole("button", { name: "Salvar recorrência" }).click();
    await expect(page.locator("li", { hasText: "Aluguel teste" })).toBeVisible();

    await page.goto("/lancamentos?" + new URLSearchParams({ m: mes() }));
    await expect(page.getByRole("link", { name: /Aluguel teste/ }).first()).toBeVisible();

    await page.goto("/recorrencias");
    const linha = page.locator("li", { hasText: "Aluguel teste" });
    await linha.getByRole("button", { name: "Pausar" }).click();
    await expect(page.locator("li", { hasText: "Aluguel teste" }).getByRole("button", { name: "Reativar" })).toBeVisible();
  });

  test("meta: cria, guarda e retira", async () => {
    await page.goto("/planejamento");
    await page.getByRole("tab", { name: /Metas/ }).click();
    const form = page.locator("details", { hasText: "Nova meta" });
    await form.locator("summary").click();
    await form.getByLabel("Nome").fill("Reserva teste");
    await form.getByLabel("Valor da meta (R$)").fill("10.000");
    await form.getByRole("button", { name: "Criar meta" }).click();

    await page.getByRole("tab", { name: /Metas/ }).click();
    // "10.000" é dez mil, não dez reais
    await expect(page.getByText("Reserva teste").locator("..").getByText(/de R\$\s10 mil|de R\$\s10\.000/)).toBeVisible();
    const card = page.locator("li, article, div.card", { hasText: "Reserva teste" }).last();
    await card.getByPlaceholder("Valor").fill("500");
    await card.getByRole("button", { name: "Guardar" }).click();
    await page.getByRole("tab", { name: /Metas/ }).click();
    await expect(page.locator("li, article, div.card", { hasText: "Reserva teste" }).last().getByText("R$ 500,00")).toBeVisible();

    const card2 = page.locator("li, article, div.card", { hasText: "Reserva teste" }).last();
    await card2.getByPlaceholder("Valor").fill("200");
    await card2.getByRole("button", { name: "Retirar" }).click();
    await page.getByRole("tab", { name: /Metas/ }).click();
    await expect(page.locator("li, article, div.card", { hasText: "Reserva teste" }).last().getByText("R$ 300,00")).toBeVisible();

    await page.goto("/relatorios?aba=metas");
    await expect(page.getByText("Reserva teste")).toBeVisible();
  });

  test("investimento e dívida: cadastra e paga parcela", async () => {
    await page.goto("/patrimonio");
    const inv = page.locator("details", { hasText: "Novo investimento" });
    await inv.locator("summary").click();
    await inv.getByLabel("Nome").fill("CDB teste");
    await inv.getByLabel("Valor investido (R$)").fill("1000");
    await inv.getByLabel("Valor atual (R$)").fill("1100");
    await inv.getByRole("button", { name: "Adicionar investimento" }).click();
    await expect(page.getByText("CDB teste").first()).toBeVisible();

    const div = page.locator("details", { hasText: "Nova dívida" });
    await div.locator("summary").click();
    await div.getByLabel("Nome").fill("Empréstimo teste");
    await div.getByLabel("Valor da parcela (R$)").fill("250");
    await div.getByLabel("Total de parcelas").fill("10");
    await div.getByLabel("1º vencimento").fill(`${mes()}-20`);
    await div.getByRole("button", { name: "Adicionar dívida" }).click();
    const linha = page.locator("li", { hasText: "Empréstimo teste" });
    await expect(linha.getByText("0/10 parcelas")).toBeVisible();

    await linha.locator("select").selectOption({ label: "Debitar de Corrente" });
    await linha.getByRole("button", { name: "Pagar parcela" }).click();
    await expect(page.locator("li", { hasText: "Empréstimo teste" }).getByText("1/10 parcelas")).toBeVisible();
  });

  test("lembretes: salva a antecedência dos avisos", async () => {
    await page.goto("/ajustes");
    await page.getByLabel("Dias de antecedência").fill("5");
    await page.locator("form", { has: page.getByLabel("Dias de antecedência") }).getByRole("button", { name: "Salvar" }).click();
    await page.reload();
    await expect(page.getByLabel("Dias de antecedência")).toHaveValue("5");
  });

  test("backup e exportações baixam arquivos válidos", async () => {
    const backup = await page.request.get("/ajustes/backup");
    expect(backup.ok()).toBeTruthy();
    const json = await backup.json();
    expect(JSON.stringify(json)).toContain("Corrente");

    const excel = await page.request.get(`/relatorios/exportar?ano=${hoje().slice(0, 4)}`);
    expect(excel.ok()).toBeTruthy();
    expect(excel.headers()["content-type"]).toContain("spreadsheet");
    expect((await excel.body()).subarray(0, 2).toString()).toBe("PK"); // arquivo .xlsx (zip)
  });

  test("modo demonstração carrega e limpa sem mexer nos dados reais", async () => {
    await page.goto("/ajustes");
    await page.getByRole("button", { name: "Carregar dados de demonstração" }).click();
    await expect(page.getByRole("button", { name: "Apagar dados de demonstração" })).toBeVisible({ timeout: 20000 });
    await page.goto("/contas");
    await expect(page.getByText("Conta Demo").first()).toBeVisible();

    await page.goto("/ajustes");
    await page.getByRole("button", { name: "Apagar dados de demonstração" }).click();
    await page.getByRole("button", { name: "Confirmar: apagar demo" }).click();
    await expect(page.getByText("Dados de demonstração apagados.")).toBeVisible({ timeout: 20000 });
    await page.goto("/contas");
    await expect(page.getByText("Conta Demo")).toHaveCount(0);
    await expect(page.getByRole("list").getByText("Corrente").first()).toBeVisible();
  });

  test("tema escuro: todas as telas abrem sem erro", async () => {
    const erros: string[] = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await page.emulateMedia({ colorScheme: "dark" });
    for (const tela of ["/", "/lancamentos", "/contas", "/planejamento", "/recorrencias", "/patrimonio", "/relatorios", "/ajustes"]) {
      await page.goto(tela);
      await expect(page.locator("h1").first()).toBeVisible();
    }
    expect(erros).toEqual([]);
  });
});
