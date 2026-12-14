import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { CatalogService } from '../../../core/catalog/catalog.service';
import { ProcedureType } from '../../../shared/models/procedure-type.model';
import { HomeAttentionComponent } from './home-attention.component';

const type = (label: string, overrides: Partial<ProcedureType> = {}): ProcedureType => ({
  value: label.toLowerCase(),
  label,
  active: true,
  dailyQuota: 10,
  remainingQuota: 4,
  slaBusinessDays: null,
  ...overrides,
});

describe('HomeAttentionComponent', () => {
  let fixture: ComponentFixture<HomeAttentionComponent>;
  let element: HTMLElement;
  let getProcedures: ReturnType<typeof vi.fn>;

  const render = async (catalog: () => Observable<ProcedureType[]>) => {
    getProcedures = vi.fn(catalog);
    await TestBed.configureTestingModule({
      imports: [HomeAttentionComponent],
      providers: [provideRouter([]), { provide: CatalogService, useValue: { getProcedures } }],
    }).compileComponents();
    fixture = TestBed.createComponent(HomeAttentionComponent);
    element = fixture.nativeElement;
    await fixture.whenStable();
  };
  const items = () =>
    Array.from(element.querySelectorAll('.attention__text'), (item) => item.textContent?.trim());

  it('no se muestra si no hay nada que atender', async () => {
    await render(() =>
      of([type('Bache en calle'), type('Ruido', { dailyQuota: null, remainingQuota: null })]),
    );
    expect(element.querySelector('section')).toBeNull();
  });

  it('avisa los tipos activos sin cupo, con enlace a Administración', async () => {
    await render(() =>
      of([
        type('Bache en calle', { remainingQuota: 0 }),
        type('Histórico', { active: false, remainingQuota: 0 }),
      ]),
    );
    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Requiere atención');
    expect(items()).toEqual(['Bache en calle agotó su cupo diario.']);
    const links = Array.from(element.querySelectorAll('a'), (link) => link.getAttribute('href'));
    expect(links).toEqual(['/administracion']);
    expect(element.querySelector('.attention__item--accent')).not.toBeNull();
  });

  it('nombra hasta tres tipos y resume el resto, en plural', async () => {
    await render(() =>
      of(['A', 'B', 'C', 'D', 'E'].map((label) => type(label, { remainingQuota: 0 }))),
    );
    expect(items()).toEqual(['5 tipos agotaron su cupo diario: A, B, C y 2 más.']);
  });

  it('si el catálogo falla lo dice y permite reintentar', async () => {
    await render(() => throwError(() => new HttpErrorResponse({ status: 503 })));
    expect(items()).toEqual(['No pudimos revisar los cupos del catálogo.']);
    getProcedures.mockReturnValue(of([type('Bache en calle')]));
    element.querySelector<HTMLButtonElement>('button')!.click();
    await fixture.whenStable();
    expect(getProcedures).toHaveBeenCalledTimes(2);
    expect(element.querySelector('section')).toBeNull();
  });
});
