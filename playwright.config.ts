import { defineConfig, devices } from "@playwright/test";

// Testes de ponta a ponta. Sobem o app com E2E_MOCK=1 (banco de teste em memória).
// Localmente, PW_CHROME aponta para um Chrome já instalado, se quiser usar um.
const PORT = 3100;
const chrome = process.env.PW_CHROME ? { launchOptions: { executablePath: process.env.PW_CHROME } } : {};

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "celular", use: { ...devices["Pixel 7"], ...chrome }, testIgnore: /computador\.spec\.ts/ },
    { name: "computador", use: { ...devices["Desktop Chrome"], ...chrome }, testMatch: /computador\.spec\.ts/ },
  ],
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    env: { E2E_MOCK: "1", NEXT_PUBLIC_SUPABASE_URL: "http://localhost", NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e", NEXT_TELEMETRY_DISABLED: "1" },
  },
});
