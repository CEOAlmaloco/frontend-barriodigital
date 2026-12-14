import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

export type StateTone = 'neutral' | 'success' | 'error';

/**
 * Vacío, error o sin permiso de una fuente de datos. `card` va directo sobre la página, `inset` dentro de
 * una tarjeta que ya existe y `compact` dentro de un bloque angosto. La acción va como contenido.
 */
export type StateVariant = 'card' | 'inset' | 'compact';

@Component({
  selector: 'app-state',
  imports: [MatIcon],
  template: `
    <span class="state__icon" aria-hidden="true">
      <mat-icon>{{ icon() }}</mat-icon>
    </span>
    <div class="state__body">
      @switch (headingLevel()) {
        @case (1) {
          <h1 class="state__title" tabindex="-1">{{ heading() }}</h1>
        }
        @case (2) {
          <h2 class="state__title">{{ heading() }}</h2>
        }
        @case (3) {
          <h3 class="state__title">{{ heading() }}</h3>
        }
        @default {
          <p class="state__title">{{ heading() }}</p>
        }
      }
      @if (message()) {
        <p class="state__text">{{ message() }}</p>
      }
      <div class="state__actions"><ng-content /></div>
    </div>
  `,
  styleUrl: './state.component.scss',
  host: {
    class: 'state',
    '[class.state--card]': "variant() === 'card'",
    '[class.state--inset]': "variant() === 'inset'",
    '[class.state--compact]': "variant() === 'compact'",
    '[class.state--error]': "tone() === 'error'",
    '[class.state--success]': "tone() === 'success'",
    '[attr.role]': "tone() === 'error' ? 'alert' : null",
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StateComponent {
  readonly icon = input.required<string>();
  readonly heading = input.required<string>();
  readonly message = input('');
  readonly tone = input<StateTone>('neutral');
  readonly variant = input<StateVariant>('card');
  /**
   * Nivel del título según la sección que lo contiene: 1 cuando el estado reemplaza la página completa; null
   * lo deja como párrafo en bloques con título propio.
   */
  readonly headingLevel = input<1 | 2 | 3 | null>(3);
}
