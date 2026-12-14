import { Browser, expect, test } from '@playwright/test';

import { mockBff } from './support/bff';

/**
 * Criterio de EP3.5-12: el alta carga en menos de 5 s con 3G emulado en un teléfono de gama baja. Perfil:
 * 1,6 Mbps de bajada, 750 kbps de subida y 150 ms de latencia, con la CPU 4 veces más lenta (perfil móvil de
 * Lighthouse). "Carga" es hasta que el selector de tipo está visible y habilitado, es decir, con el catálogo.
 */
const BUDGET_MS = 5_000;
const RUNS = 3;
const NETWORK = {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};
const CPU_SLOWDOWN = 4;

async function loadAlta(browser: Browser): Promise<{ ms: number; scripts: string[] }> {
  // Contexto nuevo en cada corrida: sin caché, como la primera visita de un vecino
  const context = await browser.newContext({
    viewport: { width: 360, height: 640 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'es-CL',
    ignoreHTTPSErrors: true,
  });
  const page = await context.newPage();
  // El BFF simulado responde con la misma latencia que la red emulada
  await mockBff(page, { latencyMs: NETWORK.latency });
  await page.addInitScript(() => sessionStorage.setItem('bd.e2e.role', 'Vecino'));
  const scripts: string[] = [];
  page.on('response', async (response) => {
    if (response.request().resourceType() === 'script') scripts.push(await response.text());
  });

  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', NETWORK);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN });

  await page.goto('/tramites', { waitUntil: 'commit' });
  const type = page.locator('#request-procedure-type');
  await expect(type).toBeVisible({ timeout: 30_000 });
  await expect(type).not.toHaveAttribute('aria-disabled', 'true', { timeout: 30_000 });
  const ms = await page.evaluate(() => performance.now());
  await context.close();
  return { ms, scripts };
}

test('el alta carga en menos de 5 s con 3G y CPU lenta, sin descargar el mapa', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const runs = [];
  for (let i = 0; i < RUNS; i++) runs.push(await loadAlta(browser));

  const times = runs.map((run) => Math.round(run.ms)).sort((a, b) => a - b);
  const median = times[Math.floor(times.length / 2)];
  test.info().annotations.push({ type: 'alta (ms)', description: times.join(', ') });
  console.log(`Alta con 3G y CPU x${CPU_SLOWDOWN}: ${times.join(' / ')} ms (mediana ${median} ms)`);

  expect(median).toBeLessThan(BUDGET_MS);
  // Leaflet se carga al elegir «Marcar en el mapa», no al abrir el alta
  for (const run of runs) {
    expect(run.scripts.some((source) => source.includes('leaflet-container'))).toBe(false);
  }
});
