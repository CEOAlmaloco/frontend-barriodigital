import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

export type NoticeTone = 'accent' | 'error' | 'success' | 'info';

const DEFAULT_ICONS: Record<NoticeTone, string> = {
  accent: 'warning',
  error: 'error',
  success: 'check_circle',
  info: 'info',
};

/**
 * Aviso en línea: datos desactualizados o parciales (acento), una falla (error), un resultado (éxito) o un
 * dato de contexto (info). El texto va como contenido y la acción con el atributo `noticeAction`.
 */
@Component({
  selector: 'app-notice',
  imports: [MatIcon],
  template: `
    <mat-icon class="notice__icon" aria-hidden="true">{{ iconName() }}</mat-icon>
    <div class="notice__text"><ng-content /></div>
    <div class="notice__action"><ng-content select="[noticeAction]" /></div>
  `,
  styleUrl: './notice.component.scss',
  host: {
    class: 'notice',
    '[class.notice--accent]': "tone() === 'accent'",
    '[class.notice--error]': "tone() === 'error'",
    '[class.notice--success]': "tone() === 'success'",
    '[class.notice--info]': "tone() === 'info'",
    '[attr.role]': "tone() === 'error' ? 'alert' : 'status'",
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NoticeComponent {
  readonly tone = input<NoticeTone>('accent');
  readonly icon = input<string | null>(null);

  protected readonly iconName = computed(() => this.icon() ?? DEFAULT_ICONS[this.tone()]);
}
