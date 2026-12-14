import { defineConfig, devices } from '@playwright/test';

/**
 * Accesibilidad y rendimiento sobre el build e2e (`npm run build:e2e`): sesión simulada y BFF simulado, sin
 * Entra ID ni backend. Los recorridos contra el sistema completo son de las pruebas de extremo a extremo.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'https://localhost:4300',
    ignoreHTTPSErrors: true,
    locale: 'es-CL',
    timezoneId: 'America/Santiago',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'node e2e/serve.mjs dist-e2e/browser 4300',
    url: 'https://localhost:4300',
    ignoreHTTPSErrors: true,
    reuseExistingServer: !process.env['CI'],
  },
});
