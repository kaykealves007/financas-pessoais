import { expect, test } from "@playwright/test";
import { entrar, resetar } from "./helpers";

test("no computador: menu lateral, botão + flutuante e relatório", async ({ page }) => {
  await resetar(page);
  await entrar(page);
  await expect(page.getByRole("link", { name: "Relatórios" })).toBeVisible();
  await page.locator('button[aria-label="Novo lançamento"]:visible').click();
  await expect(page.getByRole("dialog", { name: "Novo lançamento" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Relatórios" }).click();
  await expect(page.getByRole("heading", { name: "Relatórios" })).toBeVisible();
  await page.getByRole("tab", { name: "Ano" }).click();
  await expect(page.getByRole("heading", { name: "Para a declaração do IR" })).toBeVisible();
});
