import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

/** `neutral` es el tono de identidad; `plain` deja solo el texto atenuado, para valores que no son un estado. */
export type BadgeTone = 'neutral' | 'secondary' | 'success' | 'warning' | 'error' | 'plain';

/** Insignia con texto, tono por significado e ícono opcional. Cada dominio traduce su enum a tono y texto. */
@Component({
  selector: 'app-status-badge',
  imports: [MatIcon],
  template: `
    <span class="badge badge--{{ tone() }}">
      @if (icon(); as icon) {
        <mat-icon aria-hidden="true">{{ icon }}</mat-icon>
      }
      {{ label() }}
    </span>
  `,
  styleUrl: './status-badge.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusBadgeComponent {
  readonly label = input.required<string>();
  readonly tone = input<BadgeTone>('neutral');
  readonly icon = input<string | null>(null);
}
