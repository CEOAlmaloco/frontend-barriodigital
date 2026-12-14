import AxeBuilder from '@axe-core/playwright';
import { Page, expect, test } from '@playwright/test';

import { ContrastMode, E2eRole, openApp, settled } from './support/app';

/** WCAG 2.2 AA, como exige la guía de interfaz. axe detecta una parte de las barreras: no reemplaza la revisión manual. */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

interface Screen {
  name: string;
  path: string;
  role?: E2eRole;
}

/** Las seis pantallas de EP3.5-12 y la página de componentes. */
const SCREENS: readonly Screen[] = [
  { name: 'inicio', path: '/inicio', role: 'Vecino' },
  { name: 'listado', path: '/tramites', role: 'Funcionario' },
  { name: 'alta', path: '/tramites', role: 'Vecino' },
  { name: 'detalle', path: '/tramites/req-1', role: 'Funcionario' },
  { name: 'reportería', path: '/reportes', role: 'Admin' },
  { name: 'auditoría', path: '/auditoria', role: 'Auditor' },
  { name: 'componentes', path: '/componentes' },
];

const CONTRASTS: readonly ContrastMode[] = ['light', 'dark', 'high', 'negative'];

async function expectNoViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = results.violations.map(
    (violation) =>
      `${violation.id} (${violation.impact}): ${violation.nodes
        .slice(0, 3)
        .map((node) => node.target.join(' '))
        .join(' | ')}`,
  );
  expect(summary, 'Infracciones de WCAG 2.2 AA').toEqual([]);
}

for (const screen of SCREENS) {
  test.describe(`${screen.name}`, () => {
    for (const contrast of CONTRASTS) {
      test(`cumple WCAG 2.2 AA en contraste ${contrast}`, async ({ page }) => {
        await openApp(page, screen.path, { role: screen.role, contrast });
        await settled(page);
        await expect(page.locator('h1')).toHaveCount(1);
        await expectNoViolations(page);
      });
    }

    test('con el texto al máximo y 320 px de ancho no hay scroll horizontal', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 800 });
      await openApp(page, screen.path, { role: screen.role, textStep: 4 });
      await settled(page);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, 'Ancho que sobra (WCAG 1.4.10)').toBeLessThanOrEqual(0);
    });
  });
}

test.describe('estados de error', () => {
  const failures = [
    {
      name: 'listado sin requests',
      path: '/tramites',
      role: 'Funcionario',
      fail: { requests: 503 },
    },
    { name: 'inicio sin report', path: '/inicio', role: 'Admin', fail: { report: 503 } },
    { name: 'reportería sin report', path: '/reportes', role: 'Admin', fail: { report: 503 } },
    { name: 'auditoría sin permiso', path: '/auditoria', role: 'Auditor', fail: { audit: 403 } },
  ] as const;

  for (const failure of failures) {
    test(`${failure.name}: el error se anuncia y cumple WCAG 2.2 AA`, async ({ page }) => {
      await openApp(page, failure.path, { role: failure.role, fail: failure.fail });
      await settled(page);
      await expect(page.locator('[role="alert"]').first()).toBeVisible();
      await expectNoViolations(page);
    });
  }
});

test('el alta con errores resume los campos y lleva el foco al resumen', async ({ page }) => {
  await openApp(page, '/tramites', { role: 'Vecino' });
  await settled(page);

  await page.getByRole('button', { name: 'Ingresar trámite' }).click();

  const summary = page.locator('app-form-error-summary [role="alert"]');
  await expect(summary).toBeFocused();
  await expect(summary.getByRole('heading')).toHaveText('Revisa 3 campos antes de enviar');
  await summary.getByRole('link', { name: 'Describe el trámite.' }).click();
  await expect(page.locator('#request-description')).toBeFocused();
  await expectNoViolations(page);
});

test('sin conexión la página lo avisa', async ({ page, context }) => {
  await openApp(page, '/inicio', { role: 'Vecino' });
  await settled(page);
  await context.setOffline(true);
  await expect(
    page.getByRole('status').filter({ hasText: 'Sin conexión a internet' }),
  ).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText('Sin conexión a internet')).toHaveCount(0);
});
