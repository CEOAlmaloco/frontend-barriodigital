import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { FilterPanelComponent } from './filter-panel/filter-panel.component';
import {
  FormErrorItem,
  FormErrorSummaryComponent,
} from './form-error-summary/form-error-summary.component';
import { NoticeComponent, NoticeTone } from './notice/notice.component';
import { PageHeaderComponent } from './page-header/page-header.component';
import { StateComponent, StateTone } from './state/state.component';
import { StatusBadgeComponent } from './status-badge/status-badge.component';
import { TimelineComponent, TimelineEntry } from './timeline/timeline.component';

@Component({
  imports: [
    FilterPanelComponent,
    FormErrorSummaryComponent,
    NoticeComponent,
    PageHeaderComponent,
    StateComponent,
    StatusBadgeComponent,
    TimelineComponent,
  ],
  template: `
    <app-page-header heading="Trámites" description="Ingresa y revisa tus trámites.">
      <button type="button">Nuevo trámite</button>
    </app-page-header>
    <app-state
      [tone]="stateTone()"
      [headingLevel]="headingLevel()"
      icon="inbox"
      heading="Todavía no hay trámites"
    />
    <app-notice [tone]="noticeTone()">Texto del aviso</app-notice>
    <app-status-badge label="Por vencer" tone="warning" icon="hourglass_bottom" />
    <app-filter-panel panelId="panel" label="Filtros" [activeCount]="2">
      <input aria-label="Campo de filtro" />
    </app-filter-panel>
    <app-form-error-summary [errors]="errors()" />
    <input id="field-a" aria-label="Campo A" />
    <app-timeline [entries]="entries" label="Eventos" [loading]="timelineLoading()">
      <ng-template let-entry
        ><p class="entry">{{ entry.id }}</p></ng-template
      >
    </app-timeline>
  `,
})
class HostComponent {
  readonly stateTone = signal<StateTone>('neutral');
  readonly headingLevel = signal<1 | 2 | 3 | null>(3);
  readonly noticeTone = signal<NoticeTone>('accent');
  readonly errors = signal<FormErrorItem[]>([]);
  readonly timelineLoading = signal(false);
  readonly entries: TimelineEntry[] = [
    { id: 'b', icon: 'add', tone: 'primary' },
    { id: 'a', icon: 'block', tone: 'error' },
  ];
}

describe('Componentes compartidos', () => {
  async function render() {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    return {
      fixture,
      host: fixture.componentInstance,
      element: fixture.nativeElement as HTMLElement,
    };
  }

  it('el encabezado es el único h1, con su descripción y acciones, y puede recibir el foco', async () => {
    const { fixture, element } = await render();
    const header = fixture.debugElement.children[0].componentInstance as PageHeaderComponent;

    expect(element.querySelectorAll('h1')).toHaveLength(1);
    expect(element.querySelector('h1')?.textContent?.trim()).toBe('Trámites');
    expect(element.querySelector('.page-header__description')?.textContent).toContain(
      'Ingresa y revisa tus trámites.',
    );
    header.focus();
    expect(document.activeElement).toBe(element.querySelector('h1'));
  });

  it('el estado de error se anuncia como alerta y el título sigue el nivel pedido', async () => {
    const { fixture, host, element } = await render();
    const state = () => element.querySelector('app-state')!;

    expect(state().getAttribute('role')).toBeNull();
    expect(state().querySelector('h3')?.textContent?.trim()).toBe('Todavía no hay trámites');

    host.stateTone.set('error');
    host.headingLevel.set(null);
    await fixture.whenStable();
    expect(state().getAttribute('role')).toBe('alert');
    expect(state().querySelector('h3')).toBeNull();
    expect(state().querySelector('p.state__title')?.textContent?.trim()).toBe(
      'Todavía no hay trámites',
    );
  });

  it('el aviso de error es una alerta; los demás, un estado', async () => {
    const { fixture, host, element } = await render();
    const notice = () => element.querySelector('app-notice')!;

    expect(notice().getAttribute('role')).toBe('status');
    expect(notice().textContent).toContain('warning');
    host.noticeTone.set('error');
    await fixture.whenStable();
    expect(notice().getAttribute('role')).toBe('alert');
    expect(notice().classList).toContain('notice--error');
  });

  it('la insignia lleva texto además del tono, con el ícono oculto a lectores', async () => {
    const { element } = await render();
    const badge = element.querySelector('app-status-badge .badge')!;

    expect(badge.classList).toContain('badge--warning');
    expect(badge.textContent).toContain('Por vencer');
    expect(badge.querySelector('mat-icon')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('el panel de filtros dice cuántos hay activos y se despliega con su botón', async () => {
    const { fixture, element } = await render();
    const toggle = element.querySelector<HTMLButtonElement>('.filter-panel__toggle')!;
    const collapse = element.querySelector('.filter-panel__collapse')!;

    expect(toggle.textContent).toContain('2 activos');
    expect(toggle.getAttribute('aria-controls')).toBe('panel');
    expect(element.querySelector('#panel')?.getAttribute('role')).toBe('group');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(collapse.classList).toContain('filter-panel__collapse--open');
  });

  it('el resumen de errores cuenta en singular o plural, toma el foco y lleva a cada campo', async () => {
    const { fixture, host, element } = await render();
    expect(element.querySelector('app-form-error-summary [role="alert"]')).toBeNull();

    host.errors.set([{ target: 'field-a', text: 'Completa el campo A.' }]);
    await fixture.whenStable();
    const summary = element.querySelector<HTMLElement>('app-form-error-summary [role="alert"]')!;
    expect(summary.querySelector('h3')?.textContent?.trim()).toBe('Revisa 1 campo antes de enviar');
    expect(document.activeElement).toBe(summary);

    summary.querySelector('a')!.click();
    expect(document.activeElement).toBe(element.querySelector('#field-a'));

    host.errors.set([
      { target: 'field-a', text: 'Completa el campo A.' },
      { target: 'field-b', text: 'Completa el campo B.' },
    ]);
    await fixture.whenStable();
    expect(summary.querySelector('h3')?.textContent?.trim()).toBe(
      'Revisa 2 campos antes de enviar',
    );
  });

  it('la línea de tiempo respeta el orden y el tono de cada evento, y su silueta se oculta a lectores', async () => {
    const { fixture, host, element } = await render();
    const items = [...element.querySelectorAll('app-timeline li')];

    expect(element.querySelector('app-timeline ol')?.getAttribute('aria-label')).toBe('Eventos');
    expect(items.map((item) => item.querySelector('.entry')?.textContent)).toEqual(['b', 'a']);
    expect(items[1].classList).toContain('timeline__event--error');

    host.timelineLoading.set(true);
    await fixture.whenStable();
    expect(element.querySelector('app-timeline ol')?.getAttribute('aria-hidden')).toBe('true');
    expect(element.querySelector('app-timeline .entry')).toBeNull();
  });
});
