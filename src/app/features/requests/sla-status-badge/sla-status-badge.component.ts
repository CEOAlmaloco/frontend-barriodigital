import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatTooltip } from '@angular/material/tooltip';

import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';
import { SlaStatus } from '../../../shared/models/report.model';
import { SLA_STATUS_VIEW } from '../requests.constants';

/**
 * Estado del plazo para el staff. `null` es una proyección parcial o un trámite que report no conoce
 * (EP3-07, sección 4): se distingue de "Sin plazo".
 */
@Component({
  selector: 'app-sla-status-badge',
  imports: [MatTooltip, StatusBadgeComponent],
  template: `
    @if (view(); as view) {
      <app-status-badge [label]="view.label" [tone]="view.tone" [icon]="view.icon" />
    } @else {
      <span
        class="sla--unknown"
        role="img"
        aria-label="Sin información de plazo"
        matTooltip="Sin información de plazo"
        >—</span
      >
    }
  `,
  styles: `
    :host {
      display: inline-flex;
    }

    .sla--unknown {
      padding-inline: 4px;
      color: var(--bd-text-muted);
      cursor: help;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SlaStatusBadgeComponent {
  readonly status = input.required<SlaStatus | null>();

  protected readonly view = computed(() => {
    const status = this.status();
    return status ? (SLA_STATUS_VIEW[status] ?? null) : null;
  });
}
