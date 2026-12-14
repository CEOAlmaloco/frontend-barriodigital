import { Routes } from '@angular/router';

export const DEV_ROUTES: Routes = [
  {
    path: 'componentes',
    loadComponent: () =>
      import('./features/design-system/design-system.component').then(
        (m) => m.DesignSystemComponent,
      ),
    title: 'Componentes | BarrioDigital',
  },
];
