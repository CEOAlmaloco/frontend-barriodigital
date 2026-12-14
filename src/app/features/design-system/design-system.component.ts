import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';

import { ConfirmService } from '../../shared/components/confirm-dialog/confirm.service';
import { FilterPanelComponent } from '../../shared/components/filter-panel/filter-panel.component';
import {
  FormErrorItem,
  FormErrorSummaryComponent,
  formErrors,
} from '../../shared/components/form-error-summary/form-error-summary.component';
import { NoticeComponent } from '../../shared/components/notice/notice.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { ResponsiveListComponent } from '../../shared/components/responsive-list/responsive-list.component';
import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { StateComponent } from '../../shared/components/state/state.component';
import {
  TimelineComponent,
  TimelineEntry,
} from '../../shared/components/timeline/timeline.component';
import { SlaStatus } from '../../shared/models/report.model';
import { RequestStatus } from '../../shared/models/request.model';
import { RequestStatusBadgeComponent } from '../requests/request-status-badge/request-status-badge.component';
import { REQUEST_STATUSES, SLA_STATUS_VIEW } from '../requests/requests.constants';
import { SlaStatusBadgeComponent } from '../requests/sla-status-badge/sla-status-badge.component';

interface SampleRow {
  folio: string;
  title: string;
  status: RequestStatus;
  sla: SlaStatus | null;
  unit: string;
}

interface SampleEvent extends TimelineEntry {
  title: string;
  when: string;
  iso: string;
  actor: string;
  note: string;
}

/**
 * Página interna con los componentes compartidos en todos sus estados, con datos ficticios. Solo existe en las
 * configuraciones de desarrollo y pruebas (dev-routes.development.ts); las pruebas de accesibilidad la recorren.
 */
@Component({
  selector: 'app-design-system',
  imports: [
    FilterPanelComponent,
    FormErrorSummaryComponent,
    MatButton,
    MatFormFieldModule,
    MatIcon,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
    NoticeComponent,
    PageHeaderComponent,
    ReactiveFormsModule,
    RequestStatusBadgeComponent,
    ResponsiveListComponent,
    SkeletonComponent,
    SlaStatusBadgeComponent,
    StateComponent,
    TimelineComponent,
  ],
  templateUrl: './design-system.component.html',
  styleUrl: './design-system.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DesignSystemComponent {
  private readonly confirmService = inject(ConfirmService);

  protected readonly statuses = REQUEST_STATUSES;
  protected readonly slaStatuses = [...(Object.keys(SLA_STATUS_VIEW) as SlaStatus[]), null];
  protected readonly columns = ['tramite', 'estado', 'plazo', 'unidad'];
  protected readonly rows: readonly SampleRow[] = [
    {
      folio: 'BD-2026-000123',
      title: 'Bache profundo en calzada',
      status: 'EN_TERRENO',
      sla: 'POR_VENCER',
      unit: 'Dirección de Operaciones',
    },
    {
      folio: 'BD-2026-000118',
      title:
        'Luminaria apagada frente a la plaza del sector norte, junto al paradero de la avenida principal',
      status: 'EN_GESTION',
      sla: null,
      unit: 'Dirección de Obras Municipales',
    },
    {
      folio: 'BD-2026-000097',
      title: 'Microbasural en sitio eriazo',
      status: 'RESUELTO',
      sla: 'CUMPLIDO',
      unit: 'Dirección de Medio Ambiente, Aseo y Ornato',
    },
  ];
  protected readonly events: readonly SampleEvent[] = [
    {
      id: '3',
      icon: 'arrow_forward',
      tone: 'secondary',
      title: 'Cambio de estado: En gestión → En terreno',
      when: '14/12/2026 09:12',
      iso: '2026-12-14T12:12:00Z',
      actor: 'Dirección de Operaciones · Inspectora',
      note: 'Cuadrilla programada para el 15 de diciembre entre 9:00 y 13:00.',
    },
    {
      id: '2',
      icon: 'assignment_ind',
      tone: 'accent',
      title: 'Asignado a la Dirección de Operaciones',
      when: '12/12/2026 10:40',
      iso: '2026-12-12T13:40:00Z',
      actor: 'Oficina de Partes · Encargado OIRS',
      note: '',
    },
    {
      id: '1',
      icon: 'add',
      tone: 'primary',
      title: 'Ingreso del trámite',
      when: '11/12/2026 17:58',
      iso: '2026-12-11T20:58:00Z',
      actor: 'Vecino titular, por la web',
      note: '',
    },
  ];

  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly filters = new FormGroup({
    status: new FormControl('', { nonNullable: true }),
    unit: new FormControl('', { nonNullable: true }),
  });
  protected readonly form = new FormGroup({
    type: new FormControl('', { nonNullable: true, validators: Validators.required }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(20)],
    }),
  });
  protected readonly errors = signal<FormErrorItem[]>([]);
  protected readonly lastConfirm = signal<string | null>(null);

  protected submit(): void {
    this.form.markAllAsTouched();
    this.errors.set(
      formErrors([
        {
          control: this.form.controls.type,
          target: 'ds-type',
          text: 'Selecciona el tipo de trámite.',
        },
        {
          control: this.form.controls.description,
          target: 'ds-description',
          text: 'Describe el problema en al menos 20 caracteres.',
        },
      ]),
    );
  }

  protected confirm(): void {
    this.confirmService
      .confirm({
        title: '¿Desactivar «Bache en calzada»?',
        message: 'No se podrá elegir en trámites nuevos. Los existentes se conservan.',
        confirmLabel: 'Desactivar',
        destructive: true,
      })
      .subscribe((confirmed) =>
        this.lastConfirm.set(confirmed ? 'Confirmaste la acción.' : 'Cancelaste la acción.'),
      );
  }
}
