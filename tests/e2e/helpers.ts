import { expect, type Page } from "@playwright/test";

/** Data de hoje em São Paulo, AAAA-MM-DD */
export function hoje() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

export async function resetar(page: Page) {
  const r = await page.request.post("/api/test-reset");
  expect(r.ok()).toBeTruthy();
}

export async function entrar(page: Page) {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("E-mail").fill("teste@exemplo.com");
  await page.getByLabel("Senha").fill("senha-forte");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/$/);
}

/** Abre o lançamento rápido pelo "+" (barra de baixo no celular, botão flutuante no computador) */
export async function novoLancamento(page: Page) {
  await page.locator('button[aria-label="Novo lançamento"]:visible').first().click();
  const dialog = page.getByRole("dialog", { name: "Novo lançamento" });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Botão de exclusão em dois toques */
export async function confirmarExclusao(page: Page, nome: RegExp | string) {
  const url = page.url();
  await page.getByRole("button", { name: nome }).click();
  // o primeiro toque só pede confirmação: nada pode ter sido enviado ainda
  const confirmar = page.getByRole("button", { name: /Confirmar|Excluir\?/ });
  await expect(confirmar).toBeVisible();
  expect(page.url()).toBe(url);
  await confirmar.click();
}
