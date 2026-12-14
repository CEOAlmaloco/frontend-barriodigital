import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { AbstractControl } from '@angular/forms';

export interface FormErrorItem {
  /** id del control, para llevarle el foco. */
  target: string;
  /** Etiqueta y error: «Tipo de trámite: selecciónalo». */
  text: string;
}

/** Arma el resumen con los controles inválidos, en el orden del formulario. */
export function formErrors(
  fields: readonly { control: AbstractControl; target: string; text: string }[],
): FormErrorItem[] {
  return fields
    .filter((field) => field.control.invalid)
    .map(({ target, text }) => ({ target, text }));
}

/**
 * Resumen de errores al intentar enviar (WCAG 3.3.1): recibe el foco, dice cuántos campos revisar y enlaza a
 * cada uno. Se recalcula en cada envío; el error de cada campo sigue junto al campo.
 */
@Component({
  selector: 'app-form-error-summary',
  template: `
    @if (errors().length) {
      <div #summary class="summary" role="alert" tabindex="-1" aria-labelledby="form-error-title">
        <h3 id="form-error-title" class="summary__title">
          {{
            errors().length === 1
              ? 'Revisa 1 campo antes de enviar'
              : 'Revisa ' + errors().length + ' campos antes de enviar'
          }}
        </h3>
        <ul class="summary__list">
          @for (error of errors(); track error.target) {
            <li>
              <a [href]="'#' + error.target" (click)="focusField($event, error.target)">{{
                error.text
              }}</a>
            </li>
          }
        </ul>
      </div>
    }
  `,
  styleUrl: './form-error-summary.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormErrorSummaryComponent {
  readonly errors = input.required<readonly FormErrorItem[]>();

  private readonly injector = inject(Injector);
  private readonly summary = viewChild<ElementRef<HTMLElement>>('summary');

  constructor() {
    effect(() => {
      if (this.errors().length === 0) return;
      afterNextRender(() => this.summary()?.nativeElement.focus(), { injector: this.injector });
    });
  }

  /** El enlace con #id saldría de la ruta: el foco va directo al campo, y el navegador lo desplaza a la vista. */
  protected focusField(event: Event, target: string): void {
    event.preventDefault();
    const field = this.summary()?.nativeElement.ownerDocument.getElementById(target);
    field?.focus();
  }
}
