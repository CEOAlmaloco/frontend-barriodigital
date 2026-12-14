import { ChangeDetectionStrategy, Component, ElementRef, input, viewChild } from '@angular/core';

/**
 * Encabezado de página: el único `h1`, una línea que dice para qué sirve y, a la derecha, las acciones de la
 * página como contenido. `focus()` lleva el foco al título tras cambiar de vista.
 */
@Component({
  selector: 'app-page-header',
  template: `
    <div class="page-header__text">
      <h1 #title class="page-header__title" tabindex="-1">{{ heading() }}</h1>
      @if (description()) {
        <p class="page-header__description">{{ description() }}</p>
      }
      <ng-content select="[pageHeaderDetail]" />
    </div>
    <div class="page-header__actions"><ng-content /></div>
  `,
  styleUrl: './page-header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageHeaderComponent {
  readonly heading = input.required<string>();
  readonly description = input('');

  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  focus(): void {
    this.title().nativeElement.focus();
  }
}
