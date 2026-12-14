import { expect, test } from "@playwright/test";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { confirmarExclusao, entrar, hoje, novoLancamento, resetar } from "./helpers";

// Um usuário real, do primeiro acesso até exportar os dados. Os passos dependem uns dos outros.
test.describe.configure({ mode: "serial" });

test.describe("uso completo no celular", () => {
  let page: import("@playwright/test").Page;

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage({ ...test.info().project.use });
    await resetar(page);
  });
  test.afterAll(async () => page?.close());

  test("entra e vê o primeiro acesso guiado", async () => {
    await entrar(page);
    await expect(page.getByRole("heading", { name: "Comece por aqui" })).toBeVisible();
    await expect(page.getByText("Saldo consolidado")).toBeVisible();
  });

  test("cadastra uma conta com saldo", async () => {
    await page.goto("/contas");
    const form = page.locator("details", { hasText: "Nova conta" });
    await form.locator("summary").click();
    await form.getByLabel("Nome").fill("Nubank Teste");
    await form.getByLabel("Saldo atual (R$)").fill("1.000,00");
    await form.getByRole("button", { name: "Adicionar conta" }).click();
    await expect(page.getByRole("list").getByText("Nubank Teste").first()).toBeVisible();
    await expect(page.getByText("R$ 1.000,00").first()).toBeVisible();
  });

  test("cadastra um cartão de crédito", async () => {
    const form = page.locator("details", { hasText: "Novo cartão" });
    await form.locator("summary").click();
    await form.getByLabel("Nome").fill("Cartão Teste");
    await form.getByLabel("Limite (R$)").fill("5000");
    await form.getByLabel("Bandeira").selectOption("Visa");
    await form.getByLabel("Conta de pagamento").selectOption({ label: "Nubank Teste" });
    await form.getByLabel("Dia do fechamento").fill("5");
    await form.getByLabel("Dia do vencimento").fill("12");
    await form.getByRole("button", { name: "Adicionar cartão" }).click();
    await expect(page.getByText("Cartão Teste").first()).toBeVisible();
  });

  test("lança uma compra no cartão em 3x", async () => {
    await page.goto("/");
    const d = await novoLancamento(page);
    await d.getByLabel("Descrição").fill("Geladeira");
    await d.getByLabel("Valor (R$)").fill("1.200,00");
    await d.getByLabel("Pagar com").selectOption({ label: "💳 Cartão Teste" });
    await d.getByLabel("Categoria").selectOption({ label: "Compras" });
    await d.getByLabel("Parcelas").selectOption("3");
    await d.getByRole("button", { name: "Salvar lançamento" }).click();
    await expect(d.getByText("Lançamento salvo")).toBeVisible();

    await page.goto("/lancamentos?" + new URLSearchParams({ m: hoje().slice(0, 7) }));
    await expect(page.getByText("Geladeira").first()).toBeVisible();
    await expect(page.getByText("1/3")).toBeVisible();
  });

  test("a fatura certa recebe a parcela e é paga pela conta", async () => {
    await page.goto("/contas");
    await page.getByRole("link", { name: "Ver fatura" }).first().click();
    await expect(page.getByText("Fatura de")).toBeVisible();
    await expect(page.getByText("R$ 400,00").first()).toBeVisible();
    const pagar = page.locator("section", { hasText: "Pagar fatura" });
    await pagar.getByLabel("Conta").selectOption({ label: "Nubank Teste" });
    await pagar.getByRole("button", { name: "Pagar" }).click();
    await expect(page.getByText("Paga", { exact: true })).toBeVisible();

    await page.goto("/contas");
    await expect(page.getByText("R$ 600,00").first()).toBeVisible(); // 1.000 − 400
  });

  test("conta pendente aparece nos vencimentos e é marcada como paga", async () => {
    await page.goto("/");
    const d = await novoLancamento(page);
    await d.getByLabel("Descrição").fill("Energia");
    await d.getByLabel("Valor (R$)").fill("150");
    await d.getByLabel("Pagar com").selectOption({ label: "Nubank Teste" });
    await d.getByLabel("Já pago").uncheck();
    await d.getByRole("button", { name: "Salvar lançamento" }).click();
    await expect(d.getByText("Lançamento salvo")).toBeVisible();
    await page.keyboard.press("Escape");

    await page.goto("/");
    const venc = page.locator("section", { hasText: "Vencimentos · 7 dias" });
    await expect(venc.getByText("Energia")).toBeVisible();
    await venc.getByRole("button", { name: "Paguei" }).click();
    await expect(venc.getByText("Energia")).toHaveCount(0);
    await page.goto("/contas");
    await expect(page.getByText("R$ 450,00").first()).toBeVisible(); // 600 − 150
  });

  test("exclui um lançamento e desfaz", async () => {
    await page.goto("/lancamentos?" + new URLSearchParams({ m: hoje().slice(0, 7) }));
    await page.getByRole("link", { name: /Energia/ }).first().click();
    await expect(page.getByRole("heading", { name: "Editar lançamento" })).toBeVisible();
    await confirmarExclusao(page, /Excluir lançamento/);
    await expect(page.getByText("“Energia” excluído")).toBeVisible();
    await expect(page.getByRole("link", { name: /Energia/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Desfazer" }).click();
    await expect(page.getByText("Restaurado.")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("link", { name: /Energia/ }).first()).toBeVisible();
  });

  test("importa um extrato CSV e não duplica na segunda vez", async () => {
    const mes = hoje().slice(0, 7);
    const dir = mkdtempSync(join(tmpdir(), "extrato-"));
    const arquivo = join(dir, "extrato.csv");
    writeFileSync(arquivo, [
      "Data,Valor,Identificador,Descrição",
      `01/${mes.slice(5)}/${mes.slice(0, 4)},-150.00,e2e-1,SUPERMERCADO BOM PRECO`,
      `02/${mes.slice(5)}/${mes.slice(0, 4)},-32.50,e2e-2,UBER *TRIP`,
      `03/${mes.slice(5)}/${mes.slice(0, 4)},2000.00,e2e-3,PIX RECEBIDO CLIENTE`,
    ].join("\n"));

    await page.goto("/importar");
    await page.getByLabel("Importar para").selectOption({ label: "Nubank Teste" });
    await page.locator('input[type="file"]').setInputFiles(arquivo);
    await expect(page.getByText("3 de 3 selecionados")).toBeVisible();
    await page.locator("li", { hasText: "SUPERMERCADO" }).locator("select").selectOption({ label: "Mercado" });
    await page.getByRole("button", { name: "Importar 3 lançamento(s)" }).click();
    await expect(page.getByText("3 lançamento(s) importado(s)")).toBeVisible();

    await page.locator('input[type="file"]').setInputFiles(arquivo);
    await page.getByRole("button", { name: "Importar 3 lançamento(s)" }).click();
    await expect(page.getByText("0 lançamento(s) importado(s), 3 ignorado(s)")).toBeVisible();
  });

  test("a regra aprendida aparece em Categorias", async () => {
    await page.goto("/categorias");
    await expect(page.getByText("supermercado bom").first()).toBeVisible();
  });

  test("orçamento estourado fica vermelho e entra nos avisos", async () => {
    await page.goto("/planejamento");
    const linha = page.locator("li", { hasText: "Mercado" }).first();
    await linha.getByLabel("Limite de Mercado").fill("100");
    await linha.getByRole("button", { name: "OK" }).click();
    await expect(page.locator("li", { hasText: "Mercado" }).first().getByText("Passou 50%")).toBeVisible();
    await page.goto("/");
    await expect(page.getByText(/Orçamento de Mercado estourado/)).toBeVisible();
  });

  test("o olho esconde os valores e lembra a escolha", async () => {
    await page.goto("/");
    await page.getByRole("button", { name: "Esconder valores" }).first().click();
    await expect(page.locator("html")).toHaveClass(/hide-values/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/hide-values/);
    await page.getByRole("button", { name: "Mostrar valores" }).first().click();
    await expect(page.locator("html")).not.toHaveClass(/hide-values/);
  });

  test("troca para o tema escuro", async () => {
    await page.getByRole("button", { name: "Tema" }).first().click();
    await page.getByRole("menuitemradio", { name: "Escuro" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("exporta os lançamentos em CSV", async () => {
    const r = await page.request.get("/lancamentos/exportar?" + new URLSearchParams({ m: hoje().slice(0, 7) }));
    expect(r.ok()).toBeTruthy();
    const csv = await r.text();
    expect(csv).toContain("Data;Descrição;Tipo");
    expect(csv).toContain("Geladeira");
    expect(csv).toContain("1/3");
  });

  test("todas as telas abrem sem erro e cabem no celular", async () => {
    const erros: string[] = [];
    page.on("pageerror", (e) => erros.push(e.message));
    for (const tela of ["/", "/lancamentos", "/contas", "/planejamento", "/recorrencias", "/patrimonio", "/categorias", "/relatorios", "/importar", "/ajustes", "/mais"]) {
      await page.goto(tela);
      await expect(page.locator("h1").first()).toBeVisible();
      const largura = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(largura, `largura de ${tela}`).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
    }
    expect(erros).toEqual([]);
  });

  test("relatórios: mês, tendências e metas", async () => {
    await page.goto("/relatorios");
    await expect(page.getByText("O que mais mudou")).toBeVisible();
    await expect(page.getByText(/Mês em andamento/)).toBeVisible();
    await page.getByRole("tab", { name: "Tendências" }).click();
    await expect(page.getByText("Gasto por categoria · últimos")).toBeVisible();
    await page.getByRole("tab", { name: "Metas" }).click();
    await expect(page.getByText("Para cumprir os prazos")).toBeVisible();
    await page.getByRole("tab", { name: "Ano" }).click();
    await expect(page.getByText("Resumo mês a mês")).toBeVisible();
  });

  test("cria a agenda de vencimentos e o link .ics funciona", async () => {
    await page.goto("/ajustes");
    await expect(page.getByText("Lembretes de vencimento")).toBeVisible();
    await page.getByRole("button", { name: "Criar agenda de vencimentos" }).click();
    const ical = page.getByRole("link", { name: "iPhone / Outlook" });
    await expect(ical).toBeVisible();
    const webcal = (await ical.getAttribute("href"))!;
    expect(webcal).toMatch(/^webcal:\/\/.+\/api\/agenda\/[0-9a-f-]{36}\.ics$/);
    const path = new URL(webcal.replace(/^webcal:/, "http:")).pathname;
    const r = await page.request.get(path);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toContain("text/calendar");
    expect(await r.text()).toContain("BEGIN:VCALENDAR");
    const ruim = await page.request.get("/api/agenda/00000000-0000-4000-8000-000000000000.ics");
    expect(ruim.status()).toBe(404);
  });

  test("Mais mostra como instalar o app", async () => {
    await page.goto("/mais");
    await expect(page.getByText("Instale o app no celular")).toBeVisible();
  });

  test("sai da conta pelo menu Mais", async () => {
    await page.goto("/mais");
    await page.getByRole("button", { name: "Sair da conta" }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);
  });
});
