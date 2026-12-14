import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';

/**
 * Búsqueda y filtros de un listado. En móvil los filtros se pliegan tras «Filtros», con el número de los
 * activos; desde md quedan a la vista. Contenido: `filterPanelSearch` junto al botón, los campos como
 * contenido principal y `filterPanelFooter` al final. El `[formGroup]` puede ir en este mismo elemento.
 */
@Component({
  selector: 'app-filter-panel',
  imports: [MatButton, MatIcon],
  template: `
    <div class="filter-panel__bar">
      <ng-content select="[filterPanelSearch]" />
      <button
        matButton="outlined"
        type="button"
        class="filter-panel__toggle"
        [attr.aria-controls]="panelId()"
        [attr.aria-expanded]="open()"
        (click)="open.set(!open())"
      >
        <mat-icon aria-hidden="true">tune</mat-icon>
        Filtros
        @if (activeCount()) {
          <span class="filter-panel__count">
            {{ activeCount() }}<span class="cdk-visually-hidden"> activos</span>
          </span>
        }
      </button>
    </div>

    <div class="filter-panel__collapse" [class.filter-panel__collapse--open]="open()">
      <div [id]="panelId()" class="filter-panel__fields" role="group" [attr.aria-label]="label()">
        <ng-content />
      </div>
    </div>

    <ng-content select="[filterPanelFooter]" />
  `,
  styleUrl: './filter-panel.component.scss',
  host: { '[class.filter-panel--search]': 'withSearch()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilterPanelComponent {
  readonly panelId = input.required<string>();
  readonly label = input.required<string>();
  readonly activeCount = input(0);
  /** Hay un campo en `filterPanelSearch`. */
  readonly withSearch = input(false);

  protected readonly open = signal(false);
}
