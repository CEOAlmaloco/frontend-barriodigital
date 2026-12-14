import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  contentChild,
  input,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';

export type TimelineTone = 'primary' | 'secondary' | 'accent' | 'success' | 'error' | 'neutral';

export interface TimelineEntry {
  id: string;
  icon: string;
  tone: TimelineTone;
}

/**
 * Lista ordenada de eventos con ícono por tono y una línea que los une. El cuerpo de cada evento lo da la
 * vista con un `<ng-template let-entry>`; con `loading` muestra la silueta.
 */
@Component({
  selector: 'app-timeline',
  imports: [MatIcon, NgTemplateOutlet],
  template: `
    @if (loading()) {
      <ol class="timeline" aria-hidden="true">
        @for (row of skeletonRows; track row) {
          <li class="timeline__event timeline__event--neutral">
            <span class="timeline__icon"></span>
            <div class="timeline__body">
              <span class="timeline__bone"></span>
              <span class="timeline__bone timeline__bone--short"></span>
            </div>
          </li>
        }
      </ol>
    } @else {
      <ol class="timeline" [attr.aria-label]="label()">
        @for (entry of entries(); track entry.id) {
          <li class="timeline__event timeline__event--{{ entry.tone }}">
            <span class="timeline__icon" aria-hidden="true">
              <mat-icon>{{ entry.icon }}</mat-icon>
            </span>
            <div class="timeline__body">
              <ng-container *ngTemplateOutlet="item(); context: { $implicit: entry }" />
            </div>
          </li>
        }
      </ol>
    }
  `,
  styleUrl: './timeline.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimelineComponent<T extends TimelineEntry> {
  readonly entries = input.required<readonly T[]>();
  /** Dice el orden: «del más reciente al más antiguo» o al revés. */
  readonly label = input.required<string>();
  readonly loading = input(false);

  protected readonly item = contentChild.required<TemplateRef<{ $implicit: T }>>(TemplateRef);
  protected readonly skeletonRows = [1, 2, 3];
}
