import { Page } from '@playwright/test';

import { BffOptions, mockBff } from './bff';

export type E2eRole = 'Vecino' | 'Funcionario' | 'Admin' | 'Auditor';
export type ContrastMode = 'light' | 'dark' | 'high' | 'negative';

export interface OpenOptions extends BffOptions {
  /** Sin rol no hay sesión. */
  role?: E2eRole;
  contrast?: ContrastMode;
  /** Paso del control de tamaño de texto, de −1 a 4. */
  textStep?: number;
}

/**
 * Abre una ruta como lo haría el control de accesibilidad: guarda las preferencias en localStorage antes de
 * cargar, y la sesión simulada lee el rol de sessionStorage (msal-config.e2e.ts).
 */
export async function openApp(page: Page, path: string, options: OpenOptions = {}): Promise<void> {
  await mockBff(page, options);
  await page.addInitScript(
    ({ role, contrast, textStep }) => {
      if (role) sessionStorage.setItem('bd.e2e.role', role);
      localStorage.setItem(
        'bd.accessibility',
        JSON.stringify({
          textStep,
          contrast,
          contrastFollowSystem: false,
          grayscale: false,
          readableFont: false,
          underlineLinks: false,
          pauseMotion: true,
          motionFollowSystem: false,
        }),
      );
    },
    {
      role: options.role ?? null,
      contrast: options.contrast ?? 'light',
      textStep: options.textStep ?? 0,
    },
  );
  await page.goto(path);
  await page.locator('main').first().waitFor();
  // Sin la fuente de íconos, axe leería las ligaduras («more_vert») como texto visible
  await page.evaluate(() => document.fonts.ready);
}

/** Espera a que ninguna región quede cargando, para auditar el estado final y no la silueta. */
export async function settled(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(
    () => document.querySelectorAll('[aria-busy="true"]').length === 0,
    null,
    {
      timeout: 10_000,
    },
  );
}
