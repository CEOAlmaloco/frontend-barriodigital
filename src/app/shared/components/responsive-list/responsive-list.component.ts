import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Listado que es tabla desde un ancho y tarjetas debajo, con los mismos datos y acciones. La vista que no
 * corresponde queda con `display: none`, así que el lector de pantalla lee una sola. Contenido:
 * `responsiveTable` y `responsiveCards`.
 */
@Component({
  selector: 'app-responsive-list',
  template: `
    <div class="responsive-list__table"><ng-content select="[responsiveTable]" /></div>
    <div class="responsive-list__cards"><ng-content select="[responsiveCards]" /></div>
  `,
  styleUrl: './responsive-list.component.scss',
  host: { '[class.responsive-list--xl]': "breakpoint() === 'xl'" },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResponsiveListComponent {
  /** `xl` cuando las columnas no caben en una tableta. */
  readonly breakpoint = input<'md' | 'xl'>('md');
}
