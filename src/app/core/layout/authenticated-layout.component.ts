import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { SessionIdleService } from '../auth/session-idle.service';
import { ConnectivityService } from '../connectivity/connectivity.service';
import { HeaderComponent } from '../../shared/components/header/header.component';
import { NoticeComponent } from '../../shared/components/notice/notice.component';

/** Contenedor de las rutas autenticadas: el header se monta una sola vez y las páginas van debajo. */
@Component({
  selector: 'app-authenticated-layout',
  imports: [HeaderComponent, NoticeComponent, RouterOutlet],
  template: `
    <app-header />
    @if (!online()) {
      <div class="layout__offline">
        <app-notice icon="wifi_off">
          Sin conexión a internet. Se muestran los datos ya cargados y no podrás enviar cambios hasta
          que vuelva.
        </app-notice>
      </div>
    }
    <router-outlet />
  `,
  styles: `
    @use 'tokens' as *;

    // Alineado con el relleno de las páginas
    .layout__offline {
      max-width: $page-max-width;
      margin-inline: auto;
      padding: $space-4 $space-4 0;

      @media (min-width: $breakpoint-md) {
        padding-inline: $space-6;
      }

      @media (min-width: $breakpoint-lg) {
        padding-inline: $space-12;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthenticatedLayoutComponent {
  protected readonly online = inject(ConnectivityService).online;

  constructor() {
    inject(SessionIdleService).start();
  }
}
