import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { RequestStatus } from '../../../shared/models/request.model';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';
import { REQUEST_STATUS_VIEW } from '../requests.constants';

@Component({
  selector: 'app-request-status-badge',
  imports: [StatusBadgeComponent],
  template: `<app-status-badge [label]="view().label" [tone]="view().tone" />`,
  host: { style: 'display: inline-flex' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RequestStatusBadgeComponent {
  readonly status = input.required<RequestStatus>();

  protected readonly view = computed(
    () => REQUEST_STATUS_VIEW[this.status()] ?? { label: this.status(), tone: 'neutral' },
  );
}
