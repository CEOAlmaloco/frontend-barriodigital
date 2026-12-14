import { OverlayContainer } from '@angular/cdk/overlay';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroupDirective } from '@angular/forms';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSelect } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { Observable, Subject, Subscriber, firstValueFrom, of, throwError } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import { CatalogService } from '../../core/catalog/catalog.service';
import { ReportService } from '../../core/report/report.service';
import { ProcedureType } from '../../shared/models/procedure-type.model';
import { SlaBatch } from '../../shared/models/report.model';
import { Page } from '../../shared/models/page.model';
import { Request, RequestStatus, RequestTransitions } from '../../shared/models/request.model';
import { Role } from '../../shared/models/role';
import {
  RequestStatusDialogComponent,
  RequestStatusDialogResult,
} from './request-status-dialog/request-status-dialog.component';
import { RequestsComponent } from './requests.component';
import { RequestsService } from './requests.service';

/** Texto por nodo, como lo recorre un lector de pantalla: sin las ligaduras de los íconos. */
const words = (node: Node | null | undefined): string => {
  if (!node) return '';
  const copy = node.cloneNode(true) as Element;
  copy.querySelectorAll('mat-icon').forEach((icon) => icon.remove());
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent?.trim();
    if (text) parts.push(text);
  }
  return parts.join(' ');
};

describe('RequestsComponent', () => {
  const catalog: ProcedureType[] = [
    {
      value: 'alumbrado',
      label: 'Iluminación municipal',
      active: true,
      dailyQuota: 10,
      remainingQuota: 4,
      slaBusinessDays: null,
    },
    {
      value: 'otro',
      label: 'Otro servicio municipal',
      active: true,
      dailyQuota: null,
      remainingQuota: null,
      slaBusinessDays: null,
    },
    {
      value: 'historico',
      label: 'Servicio anterior',
      active: false,
      dailyQuota: 5,
      remainingQuota: 0,
      slaBusinessDays: null,
    },
  ];
  const mine: Request = {
    id: 'propio',
    description: 'Rama sobre el cable',
    procedureType: 'alumbrado',
    address: 'Calle 1',
    status: 'INGRESADO',
    rejectionReason: null,
    createdAt: '2026-09-01T12:00:00.000Z',
    solicitanteId: 'vecino-actual',
    solicitanteNombre: 'Ana María Soto',
    hasAssignee: true,
    assigneeId: 'funcionario-actual',
    assigneeName: 'Pedro Levi Manquepi',
  };
  const other: Request = {
    ...mine,
    id: 'ajeno',
    description: 'Bache de otro vecino',
    solicitanteId: 'otro-vecino',
    solicitanteNombre: 'Luis Pérez',
  };

  const page = (content: Request[]): Page<Request> => ({
    content,
    page: 0,
    size: 20,
    totalElements: content.length,
    totalPages: content.length ? 1 : 0,
  });

  let service: {
    getRequests: ReturnType<typeof vi.fn>;
    createRequest: ReturnType<typeof vi.fn>;
    getAttachment: ReturnType<typeof vi.fn>;
    getTransitions: ReturnType<typeof vi.fn>;
    changeStatus: ReturnType<typeof vi.fn>;
    exportRequests: ReturnType<typeof vi.fn>;
    findDuplicates: ReturnType<typeof vi.fn>;
    take?: ReturnType<typeof vi.fn>;
  };
  let fixture: ComponentFixture<RequestsComponent>;
  let element: HTMLElement;
  let catalogService: { getProcedures: ReturnType<typeof vi.fn> };
  let reportService: { getSlaBatch: ReturnType<typeof vi.fn> };
  /** Respuesta de report por omisión: un trámite vencido y otro sin plazo. */
  const slaBatch = (ids: readonly string[]): SlaBatch => ({
    items: ids.map((requestId) =>
      requestId === 'propio'
        ? { requestId, slaStatus: 'VENCIDO', dueDate: '2026-09-08' }
        : { requestId, slaStatus: 'SIN_PLAZO', dueDate: null },
    ),
    lastEventAt: '2026-09-09T12:00:00Z',
  });
  let getSlaBatch: (ids: readonly string[]) => Observable<SlaBatch>;
  beforeEach(() => {
    getSlaBatch = (ids) => of(slaBatch(ids));
  });

  const render = async (
    role: Role,
    getRequests: () => Observable<Page<Request>> = () => of(page([mine, other])),
    getTransitions: () => Observable<RequestTransitions> = () =>
      throwError(() => new Error('acciones no disponibles')),
    getProcedures: () => Observable<ProcedureType[]> = () => of(catalog),
    initialUrl?: string,
  ) => {
    catalogService = { getProcedures: vi.fn(getProcedures) };
    reportService = { getSlaBatch: vi.fn((ids: readonly string[]) => getSlaBatch(ids)) };
    service = {
      getRequests: vi.fn(getRequests),
      createRequest: vi.fn(() => of(mine)),
      getAttachment: vi.fn(() => of(new Blob(['image'], { type: 'image/png' }))),
      getTransitions: vi.fn(getTransitions),
      changeStatus: vi.fn(),
      exportRequests: vi.fn(() => of(new Blob(['csv'], { type: 'text/csv' }))),
      findDuplicates: vi.fn(() => of([])),
    };
    const auth = {
      role: () => role,
      hasRole: (userRole: string) => userRole === role,
      userId: () => (role === Role.Vecino ? 'vecino-actual' : 'funcionario-actual'),
    };

    await TestBed.configureTestingModule({
      imports: [RequestsComponent],
      providers: [
        { provide: RequestsService, useValue: service },
        { provide: AuthService, useValue: auth },
        { provide: CatalogService, useValue: catalogService },
        { provide: ReportService, useValue: reportService },
        provideRouter([]),
      ],
    }).compileComponents();

    if (initialUrl) {
      await TestBed.inject(Router).navigateByUrl(initialUrl);
    }
    fixture = TestBed.createComponent(RequestsComponent);
    element = fixture.nativeElement;
    await fixture.whenStable();
  };

  const text = () => element.textContent ?? '';
  const openDetails = async (root: ParentNode, requestId?: string) => {
    const trigger = [...root.querySelectorAll<HTMLButtonElement>('.requests__details')].find(
      (button) => !requestId || button.getAttribute('aria-label')?.includes(requestId),
    );
    if (!trigger) {
      throw new Error('No está el menú del trámite');
    }
    trigger.click();
    await fixture.whenStable();
    return trigger;
  };
  const menuAction = (label: string) => {
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const item = [...overlay.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) =>
        (button.querySelector('.mat-mdc-menu-item-text') ?? button).textContent?.trim() === label,
    );
    if (!item) {
      throw new Error(`No está la acción ${label}`);
    }
    return item;
  };
  const headers = () =>
    Array.from(element.querySelectorAll('th'), (header) => header.textContent?.trim());
  const submitButton = () => element.querySelector<HTMLButtonElement>('.requests__submit');
  const solicitanteNames = () => ({
    table: Array.from(element.querySelectorAll('td.mat-column-solicitante'), (cell) =>
      cell.textContent?.trim(),
    ),
    cards: Array.from(element.querySelectorAll('.requests__fields dt'))
      .filter((label) => label.textContent?.trim() === 'Solicitante')
      .map((label) => label.nextElementSibling?.textContent?.trim()),
  });

  it('Vecino: ve el formulario, los filtros y lo que entrega el servidor sin volver a filtrarlo', async () => {
    await render(Role.Vecino);

    expect(element.querySelector('.requests__card')).not.toBeNull();
    expect(element.querySelector('#requests-list-title')?.textContent).toContain('Mis trámites');
    expect(element.querySelector('.requests__filters')).not.toBeNull();
    expect(service.getRequests).toHaveBeenCalledWith({});
    expect(text()).toContain('Rama sobre el cable');
    expect(text()).toContain('Bache de otro vecino');
    expect(headers()).toEqual(['Tipo', 'Descripción', 'Estado', 'Fecha']);
    expect(solicitanteNames()).toEqual({ table: [], cards: [] });
    expect(text()).not.toContain(mine.solicitanteNombre);
    expect(text()).not.toContain(other.solicitanteNombre);
  });

  describe('posibles duplicados en el alta (EP3-79)', () => {
    const candidate = {
      id: null,
      folio: 'BD-2026-000123',
      procedureType: 'alumbrado',
      procedureLabel: 'Iluminación municipal',
      status: 'EN_GESTION' as const,
      sector: 'ralco',
      distanceMeters: null,
      createdDate: '2026-11-11',
      hasAssignee: null,
      mine: false,
    };
    const waitForSearch = async () => {
      await new Promise((resolve) => setTimeout(resolve, 550));
      fixture.detectChanges();
      await fixture.whenStable();
    };

    it('con tipo y sector consulta, avisa dentro de Ubicación y no bloquea el ingreso', async () => {
      await render(Role.Vecino);
      service.findDuplicates.mockReturnValue(of([candidate]));
      fixture.componentInstance['createForm'].setValue({
        procedureType: 'alumbrado',
        description: 'Luminaria apagada',
        address: 'Calle 1',
      });
      fixture.componentInstance['locationForm'].controls.sector.setValue('ralco');
      await waitForSearch();

      expect(service.findDuplicates).toHaveBeenCalledWith({
        procedureType: 'alumbrado',
        sector: 'ralco',
      });
      const warning = element.querySelector('.requests__location app-request-duplicate-warning');
      expect(words(warning)).toContain('Hay 1 trámite abierto que podría estar relacionado');
      expect(words(warning)).toContain('BD-2026-000123');
      expect(submitButton()?.disabled).toBe(false);

      submitButton()?.click();
      await fixture.whenStable();
      expect(service.createRequest).toHaveBeenCalled();
    });

    it('sin punto y con "Otro sector" no consulta', async () => {
      await render(Role.Vecino);
      fixture.componentInstance['createForm'].controls.procedureType.setValue('alumbrado');
      fixture.componentInstance['locationForm'].controls.sector.setValue('otro');
      await waitForSearch();

      expect(service.findDuplicates).not.toHaveBeenCalled();
    });

    it('el personal no tiene el aviso', async () => {
      await render(Role.Funcionario);

      expect(element.querySelector('app-request-duplicate-warning')).toBeNull();
      expect(service.findDuplicates).not.toHaveBeenCalled();
    });
  });

  describe('privacidad en el alta', () => {
    const imagePicker = () =>
      element.querySelector<HTMLInputElement>('app-request-image-field input[type="file"]')!;
    const pickImage = async (file: File) => {
      Object.defineProperty(imagePicker(), 'files', { value: [file], configurable: true });
      imagePicker().dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it('Vecino: el aviso va justo antes de ingresar y la advertencia dentro del bloque de imagen', async () => {
      await render(Role.Vecino);

      const notice = element.querySelector('app-request-privacy-notice');
      expect(notice?.nextElementSibling).toBe(submitButton());
      const caution = element.querySelector('.requests__attachment .image-field__caution');
      expect(caution?.textContent).toMatch(/rostros/i);
      expect(caution?.textContent).toMatch(/patentes/i);
    });

    it('el personal no ve el formulario ni el aviso', async () => {
      await render(Role.Funcionario);

      expect(element.querySelector('app-request-privacy-notice')).toBeNull();
      expect(element.querySelector('app-request-image-field')).toBeNull();
    });

    it('una imagen sobre 5 MB muestra el error y bloquea el ingreso', async () => {
      await render(Role.Vecino);
      const large = new File(['x'], 'grande.jpg', { type: 'image/jpeg' });
      Object.defineProperty(large, 'size', { value: 6 * 1024 * 1024 });

      await pickImage(large);

      expect(element.querySelector('app-request-image-field [role="alert"]')?.textContent).toContain(
        'La imagen no puede superar 5 MB.',
      );
      expect(submitButton()?.disabled).toBe(true);
    });

    it('una imagen válida queda con miniatura, y Quitar vuelve al estado inicial', async () => {
      vi.stubGlobal(
        'createImageBitmap',
        vi.fn(async () => ({ width: 800, height: 600, close: vi.fn() })),
      );
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:miniatura');
      const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
      await render(Role.Vecino);

      await pickImage(new File(['x'], 'bache.jpg', { type: 'image/jpeg' }));
      await fixture.whenStable();

      expect(element.querySelector('.image-field__thumb img')?.getAttribute('src')).toBe(
        'blob:miniatura',
      );
      expect(element.querySelector('.image-field__name')?.textContent).toBe('bache.jpg');
      expect(submitButton()?.disabled).toBe(false);

      element.querySelector<HTMLButtonElement>('button[aria-label="Quitar imagen"]')!.click();
      await fixture.whenStable();

      expect(element.querySelector('.image-field__thumb')).toBeNull();
      expect(revoke).toHaveBeenCalledWith('blob:miniatura');
    });
  });

  describe('estado del plazo (EP3-53)', () => {
    const read = (node: Element) => words(node);
    const slaCells = () =>
      Array.from(element.querySelectorAll('td.mat-column-estado .requests__sla'), read);
    const cardSla = () =>
      Array.from(
        element.querySelectorAll('.requests__item .requests__fields > div:first-child'),
        read,
      );

    it('el staff consulta una sola vez por página y ve el estado junto al estado del trámite', async () => {
      await render(Role.Funcionario);

      expect(reportService.getSlaBatch).toHaveBeenCalledTimes(1);
      expect(reportService.getSlaBatch).toHaveBeenCalledWith(['propio', 'ajeno']);
      const [overdue, noSla] = slaCells();
      expect(overdue).toMatch(/^Plazo: Vencido Venció el 8 sep/);
      expect(noSla).toBe('Plazo: Sin plazo');
      expect(cardSla()[0]).toMatch(/^Plazo Vencido Venció el 8 sep/);
    });

    it('el Auditor también lo ve, sin acciones', async () => {
      await render(Role.Auditor);
      expect(reportService.getSlaBatch).toHaveBeenCalledTimes(1);
      expect(slaCells()).toHaveLength(2);
    });

    it('el Vecino no consulta report ni ve el plazo en el listado', async () => {
      await render(Role.Vecino);
      expect(reportService.getSlaBatch).not.toHaveBeenCalled();
      expect(headers()).toContain('Estado');
      expect(element.querySelector('.requests__sla, app-sla-indicator')).toBeNull();
    });

    it('un trámite que report no conoce muestra "—" con su nombre accesible', async () => {
      getSlaBatch = (ids) =>
        of({
          items: ids.map((requestId) => ({ requestId, slaStatus: null, dueDate: null })),
          lastEventAt: null,
        });
      await render(Role.Admin);
      const unknown = element.querySelector(
        'td.mat-column-estado [aria-label="Sin información de plazo"]',
      );
      expect(unknown?.textContent?.trim()).toBe('—');
    });

    it('report caído: el listado se muestra, el plazo dice "No disponible" y se reintenta solo el plazo', async () => {
      getSlaBatch = () => throwError(() => new HttpErrorResponse({ status: 503 }));
      await render(Role.Funcionario);

      expect(text()).toContain('Bache de otro vecino');
      expect(slaCells()).toEqual(['Plazo: No disponible', 'Plazo: No disponible']);
      const notice = element.querySelector('.requests__sla-notice')!;
      expect(notice.textContent).toContain('No se pudo consultar el estado de los plazos.');

      getSlaBatch = (ids) => of(slaBatch(ids));
      notice.querySelector('button')!.click();
      await fixture.whenStable();
      expect(service.getRequests).toHaveBeenCalledTimes(1);
      expect(reportService.getSlaBatch).toHaveBeenCalledTimes(2);
      expect(element.querySelector('.requests__sla-notice')).toBeNull();
      expect(slaCells()[0]).toMatch(/^Plazo: Vencido/);
    });

    it('una página nueva pide los plazos de sus propios trámites', async () => {
      await render(Role.Funcionario);
      service.getRequests.mockReturnValue(of(page([{ ...other, id: 'tercero' }])));
      fixture.componentInstance['changeQueue']('none');
      await fixture.whenStable();
      expect(reportService.getSlaBatch).toHaveBeenLastCalledWith(['tercero']);
    });
  });

  it('Funcionario: sin formulario, con filtros, Solicitante y Responsable en tabla y tarjetas', async () => {
    await render(Role.Funcionario);

    expect(element.querySelector('.requests__card')).toBeNull();
    expect(element.querySelector('#requests-list-title')?.textContent).toContain(
      'Todos los trámites',
    );
    expect(element.querySelector('.requests__filters')).not.toBeNull();
    expect(text()).toContain('Bache de otro vecino');
    expect(headers()).toEqual([
      'Tipo',
      'Descripción',
      'Solicitante',
      'Responsable',
      'Estado y plazo',
      'Fecha',
      'Acciones',
    ]);
    expect(solicitanteNames()).toEqual({
      table: [mine.solicitanteNombre, other.solicitanteNombre],
      cards: [mine.solicitanteNombre, other.solicitanteNombre],
    });
    expect(
      Array.from(element.querySelectorAll('.requests__fields dt'))
        .slice(0, 4)
        .map((label) => label.textContent?.trim()),
    ).toEqual(['Plazo', 'Solicitante', 'Responsable', 'Fecha']);
    expect(text()).not.toContain('otro-vecino');
  });

  it('Funcionario: abre la preview desde el navegador y libera la URL al cerrar', async () => {
    const requestWithImage = { ...mine, hasAttachment: true };
    const objectUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:request-preview');
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    await render(Role.Funcionario, () => of(page([requestWithImage])));

    await openDetails(element, requestWithImage.id);
    menuAction('Vista previa de imagen').click();
    await fixture.whenStable();

    expect(service.getAttachment).toHaveBeenCalledWith(requestWithImage.id);
    expect(objectUrl).toHaveBeenCalledOnce();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const image = overlay.querySelector<HTMLImageElement>(
      'img[alt="Imagen adjunta del trámite propio"]',
    );
    expect(image?.src).toBe('blob:request-preview');
    expect(overlay.textContent).toContain('Imagen adjunta del trámite');

    const closed = firstValueFrom(TestBed.inject(MatDialog).openDialogs[0].afterClosed());
    const closeButton = [...overlay.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => button.textContent?.trim() === 'Cerrar',
    );
    closeButton?.click();
    await closed;
    expect(revokeUrl).toHaveBeenCalledWith('blob:request-preview');

    objectUrl.mockRestore();
    revokeUrl.mockRestore();
  });

  it('Funcionario: la fila no repite la ubicación y el menú ofrece el mapa en otra pestaña', async () => {
    const request: Request = {
      ...mine,
      sector: 'ralco',
      locationReference: 'Frente a la plaza',
      latitude: -37.933,
      longitude: -71.317,
      locationPrecision: 'APROXIMADO',
    };
    await render(Role.Funcionario, () => of(page([request])));

    expect(text()).not.toContain('Frente a la plaza');
    await openDetails(element, request.id);
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const mapLink = [...overlay.querySelectorAll<HTMLAnchorElement>('a[mat-menu-item]')].find(
      (link) => link.textContent?.includes('Ver en el mapa'),
    );
    expect(mapLink?.href).toContain('mlat=-37.933&mlon=-71.317');
    expect(mapLink?.rel).toBe('noopener noreferrer');
    expect(mapLink?.getAttribute('aria-label')).toContain('se abre en otra pestaña');
  });

  it.each([
    { name: null, expected: 'Sin nombre' },
    { name: undefined, expected: 'Sin nombre' },
    { name: '', expected: 'Sin nombre' },
    { name: '   ', expected: 'Sin nombre' },
    { name: '  Ana María Soto  ', expected: 'Ana María Soto' },
    { name: 'oid-del-creador', expected: 'oid-del-creador' },
    {
      name: 'Nombre extenso '.repeat(14).slice(0, 200),
      expected: 'Nombre extenso '.repeat(14).slice(0, 200).trim(),
    },
    { name: 'X'.repeat(200), expected: 'X'.repeat(200) },
    { name: '<b>Ana</b>', expected: '<b>Ana</b>' },
  ])('presenta $name como $expected en ambas vistas', async ({ name, expected }) => {
    const request: Request = { ...mine, solicitanteNombre: name };
    if (name === undefined) delete request.solicitanteNombre;
    await render(Role.Funcionario, () => of(page([request])));

    expect(solicitanteNames()).toEqual({ table: [expected], cards: [expected] });
    expect(element.querySelector('td.mat-column-solicitante b')).toBeNull();
  });

  it('Funcionario: pide el listado con los filtros elegidos', async () => {
    await render(Role.Funcionario);

    fixture.componentInstance['filters'].patchValue({
      status: 'RESUELTO',
      from: new Date(2026, 8, 1),
      to: null,
    });
    await fixture.whenStable();

    expect(service.getRequests).toHaveBeenLastCalledWith({
      status: 'RESUELTO',
      from: '2026-09-01',
    });
  });

  it('Funcionario: Hasta anterior a Desde no se consulta', async () => {
    await render(Role.Funcionario);

    fixture.componentInstance['filters'].patchValue({
      status: '',
      from: new Date(2026, 9, 8),
      to: new Date(2017, 5, 22),
    });
    await fixture.whenStable();

    expect(fixture.componentInstance['filters'].controls.to.value).toBeNull();
    expect(service.getRequests).toHaveBeenLastCalledWith({ from: '2026-10-08' });

    fixture.componentInstance['filters'].patchValue({
      status: '',
      from: new Date(2026, 9, 8),
      to: new Date(2026, 9, 8),
    });
    await fixture.whenStable();

    expect(service.getRequests).toHaveBeenLastCalledWith({
      from: '2026-10-08',
      to: '2026-10-08',
    });
  });

  it('Funcionario: no consulta fechas anteriores a la municipalidad', async () => {
    await render(Role.Funcionario);

    fixture.componentInstance['filters'].patchValue({
      status: '',
      from: new Date(1123, 0, 1),
      to: new Date(1123, 5, 22),
    });
    await fixture.whenStable();

    expect(fixture.componentInstance['filters'].getRawValue()).toEqual({
      status: '',
      open: '',
      procedureType: '',
      sector: '',
      from: null,
      to: null,
    });
    expect(service.getRequests).toHaveBeenLastCalledWith({});

    const installation = new Date(2004, 11, 6);
    fixture.componentInstance['filters'].patchValue({
      status: '',
      from: installation,
      to: installation,
    });
    await fixture.whenStable();

    expect(service.getRequests).toHaveBeenLastCalledWith({
      from: '2004-12-06',
      to: '2004-12-06',
    });
  });

  it('muestra la etiqueta del tipo y, si el código no está en la lista, el código crudo', async () => {
    await render(Role.Vecino, () => of(page([mine, { ...other, procedureType: 'desconocido' }])));

    for (const container of ['.requests__table', '.requests__cards']) {
      expect(element.querySelector(container)?.textContent).toContain('Iluminación municipal');
      expect(element.querySelector(container)?.textContent).toContain('desconocido');
    }
  });

  it('no envía el formulario vacío y muestra el error de cada campo obligatorio', async () => {
    await render(Role.Vecino);

    submitButton()?.click();
    await fixture.whenStable();

    expect(service.createRequest).not.toHaveBeenCalled();
    expect(element.querySelectorAll('mat-error').length).toBe(3);
  });

  it('al enviar con errores resume los campos, recibe el foco y cada enlace lleva a su campo', async () => {
    await render(Role.Vecino);
    fixture.componentInstance['createForm'].controls.procedureType.setValue('otro');

    submitButton()?.click();
    await fixture.whenStable();

    const summary = element.querySelector<HTMLElement>('app-form-error-summary [role="alert"]')!;
    expect(summary.querySelector('h3')?.textContent?.trim()).toBe('Revisa 2 campos antes de enviar');
    expect(document.activeElement).toBe(summary);
    const links = [...summary.querySelectorAll('a')];
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      'Describe el trámite.',
      'Indica la dirección o ubicación.',
    ]);

    links[0].click();
    expect(document.activeElement).toBe(element.querySelector('#request-description'));
    expect(fixture.componentInstance['router'].url).not.toContain('#');

    fixture.componentInstance['createForm'].setValue({
      procedureType: 'otro',
      description: 'Poste caído',
      address: 'Calle 2',
    });
    submitButton()?.click();
    await fixture.whenStable();
    expect(element.querySelector('app-form-error-summary [role="alert"]')).toBeNull();
  });

  it('crea el trámite, avisa con un snackbar y recarga el listado', async () => {
    await render(Role.Vecino);
    const openSnackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    const payload = { procedureType: 'otro', description: 'Poste caído', address: 'Calle 2' };

    fixture.componentInstance['createForm'].setValue(payload);
    submitButton()?.click();
    await fixture.whenStable();

    expect(service.createRequest).toHaveBeenCalledWith(payload);
    expect(openSnackBar).toHaveBeenCalledWith('Trámite ingresado.', undefined, { duration: 3000 });
    expect(service.getRequests).toHaveBeenCalledTimes(2);
  });

  it('si falla la carga ofrece Reintentar y vuelve a pedir el listado', async () => {
    let attempts = 0;
    await render(Role.Vecino, () =>
      attempts++ === 0 ? throwError(() => new Error('sin red')) : of(page([])),
    );

    expect(text()).toContain('No pudimos cargar la información de trámites. Intenta nuevamente.');

    Array.from(element.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Reintentar'))
      ?.click();
    await fixture.whenStable();

    expect(service.getRequests).toHaveBeenCalledTimes(2);
    expect(text()).toContain('Aún no has ingresado trámites.');
  });

  it.each([
    ['INGRESADO', 'ADMITIDO', 'Admitir'],
    ['ADMITIDO', 'EN_GESTION', 'Pasar a gestión'],
    ['EN_GESTION', 'EN_TERRENO', 'Enviar a terreno'],
    ['EN_TERRENO', 'RESUELTO', 'Resolver'],
  ] as const)(
    '%s: muestra la acción principal y el menú en tabla y tarjetas',
    async (status, next, label) => {
      const transitions: RequestTransitions = {
        INGRESADO: [],
        ADMITIDO: [],
        EN_GESTION: [],
        EN_TERRENO: [],
        RESUELTO: [],
        RECHAZADO: [],
        [status]: [next, 'RECHAZADO'],
      };
      await render(
        Role.Funcionario,
        () => of(page([{ ...mine, status }])),
        () => of(transitions),
      );

      for (const container of ['.requests__table', '.requests__cards']) {
        expect(
          element.querySelector(`${container} .request-actions__primary`)?.textContent?.trim(),
        ).toBe(label);
        expect(element.querySelector(`${container} .request-actions__menu-trigger`)).not.toBeNull();
      }
    },
  );

  it.each(['loading', 'error'] as const)(
    'transiciones en %s: solo los estados terminales muestran Flujo finalizado',
    async (state) => {
      await render(
        Role.Funcionario,
        () =>
          of(page([
            mine,
            { ...other, status: 'RESUELTO' },
            { ...mine, id: 'rechazado', status: 'RECHAZADO' },
          ])),
        () =>
          state === 'loading'
            ? new Subject<RequestTransitions>()
            : throwError(() => new Error('sin red')),
      );

      for (const container of ['.requests__table', '.requests__cards']) {
        expect(element.querySelectorAll(`${container} .request-actions__finished`)).toHaveLength(2);
        expect(element.querySelector(`${container} .request-actions__primary`)).toBeNull();
        expect(element.querySelector(`${container} .request-actions__menu-trigger`)).toBeNull();
      }
    },
  );

  it.each([Role.Funcionario, Role.Vecino])(
    '%s: abre el motivo completo sin peticiones y devuelve el foco al cerrar',
    async (role) => {
      const reason = 'Primera línea.\n' + 'TextoSinEspacios'.repeat(30);
      await render(role, () =>
        of(page([
          { ...mine, status: 'RECHAZADO', rejectionReason: reason },
          { ...other, status: 'RECHAZADO', rejectionReason: '   ' },
          { ...mine, id: 'no-rechazado', rejectionReason: 'Motivo de otro estado' },
        ])),
      );
      const overlay = TestBed.inject(OverlayContainer).getContainerElement();

      for (const container of ['.requests__table', '.requests__cards']) {
        const scope = element.querySelector(container)!;
        const triggers = scope.querySelectorAll<HTMLButtonElement>('.requests__details');
        expect(triggers).toHaveLength(3);
        const trigger = triggers[0];
        expect(trigger.querySelector('mat-icon')?.textContent?.trim()).toBe('more_vert');
        expect(trigger.closest('.requests__state')?.querySelector('.badge')).not.toBeNull();
        expect(trigger.getAttribute('aria-label')).toContain(mine.id);
        expect(trigger.getAttribute('aria-label')).toContain('Más información del trámite');
        expect(scope.textContent).not.toContain('Ver motivo');
        expect(element.textContent).not.toContain(reason);
        vi.spyOn(trigger, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
        trigger.click();
        await fixture.whenStable();
        const reasonItem = menuAction('Ver motivo');
        expect(menuAction('Actividad')).not.toBeNull();
        expect(reasonItem.getAttribute('aria-label')).toContain('Ver motivo del rechazo');
        reasonItem.click();
        await fixture.whenStable();

        const dialogRef = TestBed.inject(MatDialog).openDialogs[0];
        expect(dialogRef.disableClose).toBe(false);
        expect(
          overlay
            .querySelector('mat-dialog-container')
            ?.closest('.cdk-overlay-pane')
            ?.classList.contains('request-dialog'),
        ).toBe(true);
        expect(overlay.textContent).toContain('Motivo del rechazo');
        expect(overlay.textContent).toContain('Iluminación municipal');
        expect(overlay.textContent).toContain(mine.address);
        expect(
          Array.from(overlay.querySelectorAll('dt'), (label) => label.textContent?.trim()),
        ).toEqual(['Tipo de trámite', 'Dirección o ubicación', 'Motivo']);
        expect(overlay.querySelector('dd.rejection-reason-dialog__reason')).not.toBeNull();
        expect(overlay.querySelector('.rejection-reason-dialog__reason')?.textContent).toBe(reason);
        const closed = firstValueFrom(dialogRef.afterClosed());
        overlay.querySelector<HTMLButtonElement>('mat-dialog-container button')!.click();
        await closed;
        await fixture.whenStable();

        expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(0);
        expect(document.activeElement).toBe(trigger);
      }

      expect(service.getRequests).toHaveBeenCalledTimes(1);
      expect(service.changeStatus).not.toHaveBeenCalled();
      if (role === Role.Vecino) {
        expect(element.querySelector('app-request-actions')).toBeNull();
      }
    },
  );

  it.each(['Escape', 'backdrop'] as const)(
    'el diálogo de lectura permite cerrar con %s sin recargar',
    async (closeWith) => {
      await render(Role.Vecino, () =>
        of(page([{ ...mine, status: 'RECHAZADO', rejectionReason: 'Antecedentes incompletos.' }])),
      );
      await openDetails(element);
      menuAction('Ver motivo').click();
      await fixture.whenStable();
      const overlay = TestBed.inject(OverlayContainer).getContainerElement();
      const closed = firstValueFrom(TestBed.inject(MatDialog).openDialogs[0].afterClosed());

      if (closeWith === 'Escape') {
        overlay
          .querySelector('mat-dialog-container')!
          .dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
          );
      } else {
        const backdrops = overlay.querySelectorAll<HTMLElement>('.cdk-overlay-backdrop');
        backdrops[backdrops.length - 1]!.click();
      }
      await closed;
      await fixture.whenStable();

      expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(0);
      expect(service.getRequests).toHaveBeenCalledTimes(1);
      expect(service.changeStatus).not.toHaveBeenCalled();
    },
  );

  describe('catálogo real', () => {
    const payload = { procedureType: 'alumbrado', description: 'Poste caído', address: 'Calle 2' };
    const fillForm = () => fixture.componentInstance['createForm'].setValue(payload);
    const submitDirectly = () =>
      fixture.componentInstance['submit'](
        fixture.debugElement
          .query(By.directive(FormGroupDirective))
          .injector.get(FormGroupDirective),
      );
    const reloadCatalog = () => fixture.componentInstance['loadCatalog']();
    const controls = () => fixture.componentInstance['createForm'].controls;

    it('ofrece solo activos, conserva labels históricos y no selecciona el primer tipo', async () => {
      await render(Role.Vecino, () => of(page([{ ...mine, procedureType: 'historico' }])));
      const select = fixture.debugElement.query(By.directive(MatSelect))
        .componentInstance as MatSelect;
      expect(select.options.map((option) => option.value)).toEqual(['alumbrado', 'otro']);
      expect(select.options.map((option) => option.viewValue)).toEqual([
        'Iluminación municipal',
        'Otro servicio municipal',
      ]);
      expect(controls().procedureType.value).toBe('');
      for (const container of ['.requests__table', '.requests__cards']) {
        expect(element.querySelector(container)?.textContent).toContain('Servicio anterior');
      }
    });

    it.each(['loading', 'error', 'empty', 'inactive'] as const)(
      '%s: bloquea select, botón y submit directo, conservando los textos editables',
      async (state) => {
        const getProcedures = () =>
          state === 'loading'
            ? new Subject<ProcedureType[]>()
            : state === 'error'
              ? throwError(() => new Error('sin red'))
              : of(state === 'empty' ? [] : [catalog[2]]);
        await render(Role.Vecino, () => of(page([mine])), undefined, getProcedures);
        fillForm();
        submitDirectly();
        expect(controls().procedureType.disabled).toBe(true);
        expect(submitButton()!.disabled).toBe(true);
        expect(controls().description.enabled).toBe(true);
        expect(controls().address.enabled).toBe(true);
        expect(fixture.componentInstance['createForm'].getRawValue()).toEqual(payload);
        expect(service.createRequest).not.toHaveBeenCalled();
        expect(element.querySelector('.requests__table')?.textContent).toContain('alumbrado');
        if (state === 'empty' || state === 'inactive') {
          expect(text()).toContain('No hay tipos de trámite disponibles');
        }
      },
    );

    it.each(['desconocido', 'historico'])(
      'submit directo rechaza el código %s',
      async (procedureType) => {
        await render(Role.Vecino);
        fixture.componentInstance['createForm'].setValue({ ...payload, procedureType });
        submitDirectly();
        expect(service.createRequest).not.toHaveBeenCalled();
      },
    );

    it('el error de catálogo usa el mensaje común y permite reintentar conservando campos', async () => {
      const message = 'Mensaje del BFF';
      await render(Role.Vecino, undefined, undefined, () =>
        throwError(() => new HttpErrorResponse({ status: 500, error: { message } })),
      );
      fillForm();
      expect(text()).toContain('No pudimos cargar la información de trámites. Intenta nuevamente.');
      expect(text()).not.toContain(message);
      catalogService.getProcedures.mockReturnValue(of(catalog));
      Array.from(element.querySelectorAll('button'))
        .find((button) => button.textContent?.trim() === 'Reintentar')!
        .click();
      await fixture.whenStable();
      expect(fixture.componentInstance['createForm'].getRawValue()).toEqual(payload);
      expect(controls().procedureType.enabled).toBe(true);
      expect(catalogService.getProcedures).toHaveBeenCalledTimes(2);
      expect(service.getRequests).toHaveBeenCalledTimes(1);
    });

    it.each(['removed', 'inactive'] as const)(
      'al recargar con tipo %s limpia solo la selección e informa',
      async (state) => {
        await render(Role.Vecino);
        fillForm();
        catalogService.getProcedures.mockReturnValue(
          of(state === 'removed' ? [catalog[1]] : [{ ...catalog[0], active: false }, catalog[1]]),
        );
        reloadCatalog();
        await fixture.whenStable();
        expect(fixture.componentInstance['createForm'].getRawValue()).toEqual({
          ...payload,
          procedureType: '',
        });
        expect(text()).toContain(
          'El tipo seleccionado ya no está disponible. Selecciona otro tipo de trámite.',
        );
        controls().procedureType.setValue('otro');
        await fixture.whenStable();
        expect(text()).not.toContain('El tipo seleccionado ya no está disponible.');
      },
    );

    it('conserva selección y labels anteriores tras fallo; una nueva carga válida actualiza el label', async () => {
      await render(Role.Vecino);
      fillForm();
      catalogService.getProcedures
        .mockReturnValueOnce(throwError(() => new Error('sin red')))
        .mockReturnValueOnce(of([{ ...catalog[0], label: 'Etiqueta actualizada' }]));
      reloadCatalog();
      await fixture.whenStable();
      expect(fixture.componentInstance['createForm'].getRawValue()).toEqual(payload);
      expect(text()).toContain('Iluminación municipal');
      expect(submitButton()!.disabled).toBe(true);
      submitDirectly();
      expect(service.createRequest).not.toHaveBeenCalled();
      reloadCatalog();
      await fixture.whenStable();
      expect(controls().procedureType.value).toBe('alumbrado');
      expect(text()).toContain('Etiqueta actualizada');
      expect(submitButton()!.disabled).toBe(false);
    });

    it('Funcionario: el catálogo fallido no bloquea filtros, transiciones ni diálogos y ofrece reintento', async () => {
      const transitions: RequestTransitions = {
        INGRESADO: ['ADMITIDO'],
        ADMITIDO: [],
        EN_GESTION: [],
        EN_TERRENO: [],
        RESUELTO: [],
        RECHAZADO: [],
      };
      await render(
        Role.Funcionario,
        () => of(page([mine])),
        () => of(transitions),
        () => throwError(() => new Error('sin red')),
      );
      fixture.componentInstance['filters'].patchValue({ status: 'INGRESADO' });
      await fixture.whenStable();
      element.querySelector<HTMLButtonElement>('.request-actions__primary')!.click();
      await fixture.whenStable();
      const dialog = TestBed.inject(MatDialog).openDialogs[0];
      expect(TestBed.inject(OverlayContainer).getContainerElement().textContent).toContain(
        'alumbrado',
      );
      dialog.close();
      await fixture.whenStable();
      const listCalls = service.getRequests.mock.calls.length;
      catalogService.getProcedures.mockReturnValue(of(catalog));
      Array.from(element.querySelectorAll('button'))
        .find((button) => button.textContent?.trim() === 'Reintentar')!
        .click();
      await fixture.whenStable();
      expect(service.getRequests).toHaveBeenCalledTimes(listCalls);
      expect(service.getTransitions).toHaveBeenCalledTimes(1);
      expect(text()).toContain('Iluminación municipal');
    });

    it('un fallo del listado no impide cargar el catálogo ni habilitar el formulario', async () => {
      await render(Role.Vecino, () => throwError(() => new Error('sin listado')));
      expect(fixture.componentInstance['catalogState']()).toBe('ready');
      expect(controls().procedureType.enabled).toBe(true);
      expect(text()).toContain('No pudimos cargar la información de trámites. Intenta nuevamente.');
    });

    it('los dos diálogos reciben el label inactivo al abrirse y lo conservan durante una recarga', async () => {
      const request = {
        ...mine,
        id: 'historico-rechazado',
        procedureType: 'historico',
        status: 'RECHAZADO' as const,
        rejectionReason: 'Motivo',
      };
      const transitions: RequestTransitions = {
        INGRESADO: ['ADMITIDO'],
        ADMITIDO: [],
        EN_GESTION: [],
        EN_TERRENO: [],
        RESUELTO: [],
        RECHAZADO: [],
      };
      await render(
        Role.Funcionario,
        () => of(page([mine, request])),
        () => of(transitions),
      );
      const trigger = element.querySelector<HTMLButtonElement>('.request-actions__primary')!;
      fixture.componentInstance['openStatusDialog'](
        { ...request, status: 'INGRESADO' },
        { status: 'ADMITIDO', trigger },
      );
      await fixture.whenStable();
      const overlay = TestBed.inject(OverlayContainer).getContainerElement();
      expect(overlay.textContent).toContain('Servicio anterior');
      catalogService.getProcedures.mockReturnValue(
        of([{ ...catalog[2], label: 'Nuevo label histórico' }]),
      );
      reloadCatalog();
      await fixture.whenStable();
      expect(overlay.textContent).toContain('Servicio anterior');
      const statusDialog = TestBed.inject(MatDialog).openDialogs[0];
      const statusClosed = firstValueFrom(statusDialog.afterClosed());
      statusDialog.close();
      await statusClosed;
      await fixture.whenStable();
      await openDetails(element, 'historico-rechazado');
      menuAction('Ver motivo').click();
      await fixture.whenStable();
      expect(overlay.textContent).toContain('Nuevo label histórico');
      const reasonDialog = TestBed.inject(MatDialog).openDialogs[0];
      const reasonClosed = firstValueFrom(reasonDialog.afterClosed());
      reasonDialog.close();
      await reasonClosed;
      await fixture.whenStable();
    });

    it.each([
      [400, 'El tipo de tramite no esta disponible', true],
      [400, 'procedureType invalido', true],
      [400, 'Otro error de validación', false],
      [503, 'Servicio no disponible', false],
      [500, '  ', false],
      [500, 'ORA-01407: BARRIODIGITAL.PROCEDURE_TYPES.DAILY_QUOTA; update procedure_types', false],
      [400, 'ORA-01407: BARRIODIGITAL.PROCEDURE_TYPES.DAILY_QUOTA', false],
    ] as const)(
      'POST %s (%s): conserva campos y ofrece actualizar solo para el rechazo de tipo',
      async (status, message, refresh) => {
        await render(Role.Vecino);
        fillForm();
        service.createRequest.mockReturnValue(
          throwError(() => new HttpErrorResponse({ status, error: { message } })),
        );
        submitButton()!.click();
        await fixture.whenStable();
        expect(fixture.componentInstance['createForm'].getRawValue()).toEqual(payload);
        expect(text()).toContain(
          refresh ? message : 'No se pudo ingresar el trámite. Intenta nuevamente.',
        );
        if (!refresh && message.trim()) expect(text()).not.toContain(message);
        const button = Array.from(element.querySelectorAll('button')).find(
          (button) => button.textContent?.trim() === 'Actualizar tipos de trámite',
        );
        expect(!!button).toBe(refresh);
        if (button) {
          catalogService.getProcedures.mockReturnValue(of([{ ...catalog[0], active: false }]));
          button.click();
          await fixture.whenStable();
          expect(controls().procedureType.value).toBe('');
          expect(controls().description.value).toBe(payload.description);
          expect(controls().address.value).toBe(payload.address);
        }
        expect(service.createRequest).toHaveBeenCalledTimes(1);
      },
    );

    it('una recarga no habilita controles durante el POST y un fallo posterior mantiene bloqueado el tipo', async () => {
      await render(Role.Vecino);
      fillForm();
      const response = new Subject<Request>();
      service.createRequest.mockReturnValue(response);
      submitButton()!.click();
      reloadCatalog();
      await fixture.whenStable();
      expect(fixture.componentInstance['createForm'].disabled).toBe(true);
      submitDirectly();
      expect(service.createRequest).toHaveBeenCalledTimes(1);
      catalogService.getProcedures.mockReturnValue(throwError(() => new Error('sin red')));
      reloadCatalog();
      response.error(new Error('sin red'));
      await fixture.whenStable();
      expect(controls().description.enabled).toBe(true);
      expect(controls().address.enabled).toBe(true);
      expect(controls().procedureType.disabled).toBe(true);
    });

    it('cancela consultas anteriores y al destruir, sin aceptar respuestas antiguas', async () => {
      const responses: Subscriber<ProcedureType[]>[] = [];
      const cancelled = vi.fn();
      await render(
        Role.Vecino,
        undefined,
        undefined,
        () =>
          new Observable<ProcedureType[]>((subscriber) => {
            responses.push(subscriber);
            return cancelled;
          }),
      );
      reloadCatalog();
      expect(responses[0].closed).toBe(true);
      responses[1].next(catalog);
      responses[0].next([{ ...catalog[0], label: 'Respuesta antigua' }]);
      await fixture.whenStable();
      expect(text()).toContain('Iluminación municipal');
      expect(text()).not.toContain('Respuesta antigua');
      fixture.destroy();
      expect(responses[1].closed).toBe(true);
      expect(cancelled).toHaveBeenCalledTimes(2);
    });

    it('cancela el POST pendiente al destruir la vista', async () => {
      await render(Role.Vecino);
      fillForm();
      const cancelled = vi.fn();
      service.createRequest.mockReturnValue(new Observable<Request>(() => cancelled));
      submitButton()!.click();
      await fixture.whenStable();
      fixture.destroy();
      expect(cancelled).toHaveBeenCalledTimes(1);
      expect(service.getRequests).toHaveBeenCalledTimes(1);
    });
  });

  describe('recuperación común', () => {
    const message = 'No pudimos cargar la información de trámites. Intenta nuevamente.';
    const savedMessage = 'El cambio se guardó, pero no pudimos actualizar la lista.';
    const transitions: RequestTransitions = {
      INGRESADO: ['ADMITIDO'],
      ADMITIDO: [],
      EN_GESTION: [],
      EN_TERRENO: [],
      RESUELTO: [],
      RECHAZADO: [],
    };
    const fail = () => throwError(() => new Error('sin red'));
    const recovery = () => element.querySelector<HTMLElement>('.requests__recovery')!;
    const retry = () => recovery().querySelector<HTMLButtonElement>('button')!.click();
    const retryButtons = () =>
      Array.from(element.querySelectorAll('button')).filter((button) =>
        button.textContent?.trim().endsWith('Reintentar'),
      );
    const spinner = () => recovery().querySelector('mat-progress-spinner');
    const complete = <T>(subject: Subject<T>, value: T) => {
      subject.next(value);
      subject.complete();
    };

    it('unifica tres errores; pasa de centrado a compacto y espera toda la recuperación antes del siguiente intento', async () => {
      await render(Role.Funcionario, fail, fail, fail);
      expect(element.querySelectorAll('.requests__recovery')).toHaveLength(1);
      expect(retryButtons()).toHaveLength(1);
      expect(text().split(message)).toHaveLength(2);
      expect(recovery().classList.contains('requests__status')).toBe(true);
      expect(element.querySelector('.requests__table')).toBeNull();
      const requestsResponse = new Subject<Page<Request>>();
      const catalogResponse = new Subject<ProcedureType[]>();
      const transitionsResponse = new Subject<RequestTransitions>();
      service.getRequests.mockReturnValue(requestsResponse);
      catalogService.getProcedures.mockReturnValue(catalogResponse);
      service.getTransitions.mockReturnValue(transitionsResponse);
      retry();
      fixture.componentInstance['retryFailedLoads']();
      await fixture.whenStable();
      expect(service.getRequests).toHaveBeenCalledTimes(2);
      expect(catalogService.getProcedures).toHaveBeenCalledTimes(2);
      expect(service.getTransitions).toHaveBeenCalledTimes(2);
      expect(spinner()?.getAttribute('aria-label')).toBe('Cargando información de trámites');
      expect(recovery().querySelector('button')).toBeNull();
      expect(text()).not.toContain(message);
      complete(requestsResponse, page([mine]));
      await fixture.whenStable();
      expect(recovery().classList.contains('requests__recovery--compact')).toBe(true);
      expect(element.querySelector('.requests__table')?.textContent).toContain(mine.description);
      catalogResponse.error(new Error('sin red'));
      await fixture.whenStable();
      expect(spinner()).not.toBeNull();
      expect(recovery().querySelector('button')).toBeNull();
      complete(transitionsResponse, transitions);
      await fixture.whenStable();
      expect(spinner()).toBeNull();
      expect(recovery().textContent).toContain(message);
      catalogService.getProcedures.mockReturnValue(of(catalog));
      retry();
      await fixture.whenStable();
      expect(catalogService.getProcedures).toHaveBeenCalledTimes(3);
      expect(service.getRequests).toHaveBeenCalledTimes(2);
      expect(service.getTransitions).toHaveBeenCalledTimes(2);
      expect(recovery().hidden).toBe(true);
      expect(service.createRequest).not.toHaveBeenCalled();
      expect(service.changeStatus).not.toHaveBeenCalled();
    });

    it.each(['catalog', 'transitions'] as const)(
      '%s fallido: muestra la variante compacta y reintenta solo esa consulta',
      async (query) => {
        await render(
          Role.Funcionario,
          () => of(page([mine])),
          query === 'transitions' ? fail : () => of(transitions),
          query === 'catalog' ? fail : () => of(catalog),
        );
        expect(recovery().classList.contains('requests__recovery--compact')).toBe(true);
        expect(element.querySelector('.requests__table')).not.toBeNull();
        catalogService.getProcedures.mockReturnValue(of(catalog));
        service.getTransitions.mockReturnValue(of(transitions));
        retry();
        await fixture.whenStable();
        expect(catalogService.getProcedures).toHaveBeenCalledTimes(query === 'catalog' ? 2 : 1);
        expect(service.getTransitions).toHaveBeenCalledTimes(query === 'transitions' ? 2 : 1);
        expect(service.getRequests).toHaveBeenCalledTimes(1);
        expect(recovery().hidden).toBe(true);
      },
    );

    it('nombre del tipo: catálogo actual, luego el guardado y al final el código', async () => {
      await render(Role.Funcionario);
      const label = (procedureType: string, procedureLabel: string | null) =>
        fixture.componentInstance['getTipoLabel']({ ...mine, procedureType, procedureLabel });

      // Renombrado: el catálogo manda sobre el nombre guardado al crear
      expect(label('alumbrado', 'Alumbrado público')).toBe('Iluminación municipal');
      expect(label('tipo-retirado', 'Retiro de escombros')).toBe('Retiro de escombros');
      expect(label('tipo-retirado', null)).toBe('tipo-retirado');
    });

    it('conserva campos y labels; Vecino nunca consulta transiciones y las asociaciones accesibles siguen presentes', async () => {
      await render(Role.Vecino);
      const payload = { procedureType: 'alumbrado', description: 'Poste', address: 'Calle 2' };
      fixture.componentInstance['createForm'].setValue(payload);
      catalogService.getProcedures.mockReturnValue(fail());
      service.getRequests.mockReturnValue(fail());
      fixture.componentInstance['loadCatalog']();
      fixture.componentInstance['loadRequests']();
      await fixture.whenStable();
      expect(
        fixture.componentInstance['getTipoLabel']({
          ...mine,
          procedureType: 'alumbrado',
          procedureLabel: null,
        }),
      ).toBe('Iluminación municipal');
      expect(fixture.componentInstance['createForm'].getRawValue()).toEqual(payload);
      const checkDescriptions = () => {
        const select = element.querySelector('[formControlName="procedureType"]')!;
        for (const id of (select.getAttribute('aria-describedby') ?? '')
          .split(/\s+/)
          .filter(Boolean)) {
          expect(element.querySelector(`[id="${id}"]`)).not.toBeNull();
        }
        expect(element.querySelector('#catalog-form-feedback')).not.toBeNull();
        expect(element.querySelector('#catalog-feedback')).toBeNull();
      };
      checkDescriptions();
      catalogService.getProcedures.mockReturnValue(of(catalog));
      service.getRequests.mockReturnValue(of(page([mine])));
      retry();
      await fixture.whenStable();
      expect(fixture.componentInstance['createForm'].getRawValue()).toEqual(payload);
      expect(service.getTransitions).not.toHaveBeenCalled();
      expect(service.createRequest).not.toHaveBeenCalled();
      expect(service.changeStatus).not.toHaveBeenCalled();
      fixture.componentInstance['createForm'].controls.procedureType.setValue('');
      submitButton()!.click();
      await fixture.whenStable();
      checkDescriptions();
    });

    it('conserva filtros y el aviso de cambio guardado hasta que se recupere el listado', async () => {
      await render(Role.Funcionario, () => of(page([mine])), fail);
      const filters = { status: 'INGRESADO' as const, from: new Date(2026, 8, 1), to: null };
      fixture.componentInstance['filters'].patchValue(filters);
      service.getRequests.mockReturnValue(fail());
      fixture.componentInstance['loadRequests'](true);
      catalogService.getProcedures.mockReturnValue(fail());
      fixture.componentInstance['loadCatalog']();
      await fixture.whenStable();
      expect(text()).toContain(savedMessage);
      catalogService.getProcedures.mockReturnValue(of(catalog));
      service.getTransitions.mockReturnValue(of(transitions));
      retry();
      await fixture.whenStable();
      expect(text()).toContain(savedMessage);
      expect(fixture.componentInstance['statusChangeReloadFailed']()).toBe(true);
      expect(fixture.componentInstance['filters'].getRawValue()).toMatchObject(filters);
      service.getRequests.mockReturnValue(of(page([])));
      retry();
      await fixture.whenStable();
      expect(service.getRequests).toHaveBeenLastCalledWith({
        status: 'INGRESADO',
        from: '2026-09-01',
      });
      expect(catalogService.getProcedures).toHaveBeenCalledTimes(3);
      expect(service.getTransitions).toHaveBeenCalledTimes(2);
      expect(fixture.componentInstance['statusChangeReloadFailed']()).toBe(false);
      expect(text()).not.toContain(savedMessage);
      expect(recovery().hidden).toBe(true);
      expect(service.changeStatus).not.toHaveBeenCalled();
    });

    it('mantiene un único spinner inicial de 40 y luego uno compacto de 20 sin ocultar el listado', async () => {
      const requestsResponse = new Subject<Page<Request>>();
      const catalogResponse = new Subject<ProcedureType[]>();
      const transitionsResponse = new Subject<RequestTransitions>();
      await render(
        Role.Funcionario,
        () => requestsResponse,
        () => transitionsResponse,
        () => catalogResponse,
      );
      const diameter = () =>
        fixture.debugElement.query(By.css('.requests__recovery mat-progress-spinner'))
          .componentInstance.diameter;
      expect(element.querySelectorAll('mat-progress-spinner')).toHaveLength(1);
      expect(diameter()).toBe(40);
      expect(text()).not.toContain('Cargando');
      complete(requestsResponse, page([]));
      await fixture.whenStable();
      expect(diameter()).toBe(20);
      expect(text()).toContain('Aún no hay trámites ingresados.');
      complete(catalogResponse, catalog);
      complete(transitionsResponse, transitions);
      await fixture.whenStable();
      expect(recovery().hidden).toBe(true);
      expect(spinner()).toBeNull();
    });

    it('reintenta fallos sin cancelar otra consulta en curso', async () => {
      const requestsResponse = new Subject<Page<Request>>();
      await render(Role.Vecino, () => requestsResponse, undefined, fail);
      catalogService.getProcedures.mockReturnValue(of(catalog));
      fixture.componentInstance['retryFailedLoads']();
      await fixture.whenStable();
      expect(requestsResponse.observed).toBe(true);
      expect(service.getRequests).toHaveBeenCalledTimes(1);
      expect(catalogService.getProcedures).toHaveBeenCalledTimes(2);
      complete(requestsResponse, page([mine]));
      await fixture.whenStable();
      expect(recovery().hidden).toBe(true);
      expect(service.getTransitions).not.toHaveBeenCalled();
    });

    it('conserva el diálogo abierto y su label al recuperar el catálogo sin reenviar operaciones', async () => {
      await render(
        Role.Funcionario,
        () => of(page([{ ...mine, status: 'RECHAZADO', rejectionReason: 'Motivo' }])),
        () => of(transitions),
        fail,
      );
      await openDetails(element);
      menuAction('Ver motivo').click();
      await fixture.whenStable();
      const dialog = TestBed.inject(MatDialog).openDialogs[0];
      const focused = document.activeElement;
      catalogService.getProcedures.mockReturnValue(of(catalog));
      retry();
      await fixture.whenStable();
      expect(TestBed.inject(MatDialog).openDialogs).toContain(dialog);
      expect(document.activeElement).toBe(focused);
      expect(TestBed.inject(OverlayContainer).getContainerElement().textContent).toContain(
        'alumbrado',
      );
      expect(service.createRequest).not.toHaveBeenCalled();
      expect(service.changeStatus).not.toHaveBeenCalled();
      const closed = firstValueFrom(dialog.afterClosed());
      dialog.close();
      await closed;
    });

    it.each([Role.Vecino, Role.Funcionario])(
      '%s: los estados vacíos no activan recuperación y el aviso de creación solo pertenece a Vecino',
      async (role) => {
        await render(
          role,
          () => of(page([])),
          () => of(transitions),
          () => of([]),
        );
        expect(recovery().hidden).toBe(true);
        expect(text().includes('No hay tipos de trámite disponibles')).toBe(role === Role.Vecino);
        expect(retryButtons()).toHaveLength(0);
        if (role === Role.Vecino) expect(submitButton()!.disabled).toBe(true);
        fixture.componentInstance['retryFailedLoads']();
        expect(catalogService.getProcedures).toHaveBeenCalledTimes(1);
        expect(service.getRequests).toHaveBeenCalledTimes(1);
      },
    );

    it('cancelar la recarga por filtros no termina el indicador de las otras consultas; destruir cancela el resto', async () => {
      await render(Role.Funcionario, fail, fail, fail);
      const requestsResponse = new Subject<Page<Request>>();
      const replacement = new Subject<Page<Request>>();
      const catalogResponse = new Subject<ProcedureType[]>();
      const transitionsResponse = new Subject<RequestTransitions>();
      service.getRequests.mockReturnValueOnce(requestsResponse).mockReturnValueOnce(replacement);
      catalogService.getProcedures.mockReturnValue(catalogResponse);
      service.getTransitions.mockReturnValue(transitionsResponse);
      retry();
      fixture.componentInstance['filters'].patchValue({ status: 'INGRESADO' });
      expect(requestsResponse.observed).toBe(false);
      complete(replacement, page([mine]));
      await fixture.whenStable();
      expect(fixture.componentInstance['isRecovering']()).toBe(true);
      expect(spinner()).not.toBeNull();
      fixture.destroy();
      expect(catalogResponse.observed).toBe(false);
      expect(transitionsResponse.observed).toBe(false);
      expect(fixture.componentInstance['isRecovering']()).toBe(false);
    });
  });

  describe('diálogo de cambio de estado', () => {
    const reason = '  Antecedentes incompletos.  ';
    const transitions: RequestTransitions = {
      INGRESADO: ['ADMITIDO', 'RECHAZADO'],
      ADMITIDO: ['EN_GESTION', 'RECHAZADO'],
      EN_GESTION: ['EN_TERRENO', 'RECHAZADO'],
      EN_TERRENO: ['RESUELTO', 'RECHAZADO'],
      RESUELTO: [],
      RECHAZADO: [],
    };
    const overlay = () => TestBed.inject(OverlayContainer).getContainerElement();
    const dialogButton = (label: string) =>
      Array.from(overlay().querySelectorAll<HTMLButtonElement>('button')).find(
        (button) => button.textContent?.trim() === label,
      )!;
    const openDialog = async (status: RequestStatus = 'RECHAZADO', request: Request = mine) => {
      const trigger = element.querySelector<HTMLButtonElement>('app-request-actions button')!;
      fixture.componentInstance['openStatusDialog'](request, { status, trigger });
      await fixture.whenStable();
      return TestBed.inject(MatDialog).openDialogs[0] as MatDialogRef<
        RequestStatusDialogComponent,
        RequestStatusDialogResult
      >;
    };
    const writeReason = () => {
      const textarea = overlay().querySelector<HTMLTextAreaElement>('textarea')!;
      textarea.value = reason;
      textarea.dispatchEvent(new Event('input'));
      return textarea;
    };

    beforeEach(async () => {
      await render(
        Role.Funcionario,
        () => of(page([mine, other])),
        () => of(transitions),
      );
    });

    it.each([
      ['INGRESADO', 'ADMITIDO', true],
      ['ADMITIDO', 'EN_GESTION', false],
      ['EN_GESTION', 'EN_TERRENO', true],
      ['EN_TERRENO', 'RESUELTO', true],
      ['INGRESADO', 'RECHAZADO', false],
    ] as const)(
      '%s → %s: avisa una sola vez según el estado de la respuesta',
      async (previousStatus, status, notifies) => {
        const request: Request = { ...mine, status: previousStatus };
        const responseStatus = vi.fn(() => status);
        const saved: Request = {
          ...request,
          get status() {
            return responseStatus();
          },
          rejectionReason: status === 'RECHAZADO' ? reason.trim() : null,
        };
        service.getRequests.mockReturnValue(of(page([request, other])));
        fixture.componentInstance['loadRequests']();
        await fixture.whenStable();
        service.getRequests.mockReturnValueOnce(new Subject<Page<Request>>());
        service.changeStatus.mockReturnValueOnce(of(saved));
        const openSnackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
        const dialogRef = await openDialog(status, request);
        if (status === 'RECHAZADO') writeReason();
        const closed = firstValueFrom(dialogRef.afterClosed());

        dialogRef.componentInstance['submit']();
        await closed;
        await fixture.whenStable();

        // La recarga sigue pendiente; el aviso ya leyó el estado de la respuesta del PUT.
        expect(responseStatus).toHaveBeenCalled();
        expect(openSnackBar).toHaveBeenCalledExactlyOnceWith(
          notifies
            ? 'Estado actualizado. La notificación al vecino se procesa en segundo plano.'
            : 'Estado actualizado.',
          undefined,
          { duration: 3000 },
        );
        expect(service.changeStatus).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(element.querySelector('#requests-list-title'));

        service.getRequests.mockReturnValueOnce(of(page([saved, other])));
        fixture.componentInstance['loadRequests']();
        await fixture.whenStable();
        expect(openSnackBar).toHaveBeenCalledTimes(1);
      },
    );

    it('cancelar sin enviar no muestra éxito ni recarga', async () => {
      const openSnackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
      const callsBefore = service.getRequests.mock.calls.length;
      await openDialog('ADMITIDO');
      dialogButton('Cancelar').click();
      await fixture.whenStable();

      expect(openSnackBar).not.toHaveBeenCalled();
      expect(service.changeStatus).not.toHaveBeenCalled();
      expect(service.getRequests).toHaveBeenCalledTimes(callsBefore);
    });

    it('conserva el nombre del creador en ambas vistas después del cambio de estado y la recarga', async () => {
      const saved: Request = { ...mine, status: 'ADMITIDO' };
      service.changeStatus.mockReturnValueOnce(of(saved));
      service.getRequests.mockReturnValueOnce(of(page([saved, other])));
      const callsBeforeDialog = service.getRequests.mock.calls.length;
      const dialogRef = await openDialog('ADMITIDO');
      const closed = firstValueFrom(dialogRef.afterClosed());

      dialogRef.componentInstance['submit']();
      expect(await closed).toEqual({ kind: 'saved', request: saved });
      await fixture.whenStable();

      expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(0);
      expect(service.getRequests).toHaveBeenCalledTimes(callsBeforeDialog + 1);
      expect(fixture.componentInstance['requests']()[0].status).toBe('ADMITIDO');
      expect(solicitanteNames()).toEqual({
        table: [mine.solicitanteNombre, other.solicitanteNombre],
        cards: [mine.solicitanteNombre, other.solicitanteNombre],
      });

      fixture.componentInstance['loadRequests']();
      await fixture.whenStable();
      expect(solicitanteNames().table).toEqual([mine.solicitanteNombre, other.solicitanteNombre]);
      expect(solicitanteNames().cards).toEqual([mine.solicitanteNombre, other.solicitanteNombre]);
    });

    it.each([
      ['QUOTA_EXHAUSTED', 409, 'No queda cupo disponible para este tipo de trámite.'],
      [
        'PROCEDURE_TYPE_UNAVAILABLE',
        409,
        'El tipo de trámite asociado ya no está disponible en el catálogo.',
      ],
      ['QUOTA_RESERVATION_UNCONFIRMED', 502, 'No pudimos confirmar la reserva de cupo.'],
      ['ADMISSION_RESULT_UNCONFIRMED', 502, 'No pudimos confirmar si el cambio se guardó.'],
      [
        'ADMISSION_RESPONSE_UNAVAILABLE',
        502,
        'El cambio se guardó, pero no pudimos obtener su respuesta completa.',
      ],
      [
        'QUOTA_COMPENSATION_UNCONFIRMED',
        502,
        'El cambio fue rechazado y no pudimos confirmar la devolución del cupo.',
      ],
    ])(
      '%s: explica el resultado, conserva el diálogo y solo permite consultar',
      async (code, status, message) => {
        const openSnackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
        fixture.componentInstance['filters'].patchValue({ status: 'INGRESADO' });
        await fixture.whenStable();
        service.changeStatus.mockReturnValue(
          throwError(
            () =>
              new HttpErrorResponse({
                status: Number(status),
                error: { code, message: 'mensaje que no debe usarse' },
              }),
          ),
        );
        const dialogRef = await openDialog('ADMITIDO');
        const callsBefore = service.getRequests.mock.calls.length;
        dialogButton('Confirmar admisión').click();
        await fixture.whenStable();
        expect(overlay().textContent).toContain(message);
        expect(overlay().textContent).not.toContain('El estado del trámite cambió');
        expect(TestBed.inject(MatDialog).openDialogs).toContain(dialogRef);
        expect(dialogRef.disableClose).toBe(false);
        expect(overlay().querySelector('.status-dialog__summary')).not.toBeNull();
        expect(dialogButton('Confirmar admisión')).toBeUndefined();
        dialogRef.componentInstance['submit']();
        expect(service.changeStatus).toHaveBeenCalledTimes(1);
        expect(service.getRequests).toHaveBeenCalledTimes(callsBefore);
        expect(openSnackBar).not.toHaveBeenCalled();
        const closed = firstValueFrom(dialogRef.afterClosed());
        dialogButton('Cerrar y actualizar lista').click();
        expect(await closed).toEqual({ kind: 'reload' });
        await fixture.whenStable();
        expect(service.getRequests).toHaveBeenCalledTimes(callsBefore + 1);
        expect(service.getRequests).toHaveBeenLastCalledWith({ status: 'INGRESADO' });
        expect(service.changeStatus).toHaveBeenCalledTimes(1);
        expect(openSnackBar).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(element.querySelector('#requests-list-title'));
      },
    );

    it('admisión sin respuesta de red bloquea el reenvío aunque no llegue code', async () => {
      const openSnackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
      service.changeStatus.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
      const dialogRef = await openDialog('ADMITIDO');
      dialogButton('Confirmar admisión').click();
      await fixture.whenStable();
      expect(overlay().textContent).toContain('No pudimos confirmar si el cambio se guardó.');
      dialogRef.componentInstance['submit']();
      expect(service.changeStatus).toHaveBeenCalledTimes(1);
      dialogButton('Cancelar').click();
      await fixture.whenStable();
      expect(openSnackBar).not.toHaveBeenCalled();
    });

    it.each([
      [
        400,
        'rejectionReason es obligatorio cuando el estado es RECHAZADO',
        'Indica un motivo de rechazo que no esté vacío.',
      ],
      [
        400,
        'rejectionReason no puede superar 500 caracteres',
        'El motivo de rechazo no puede superar 500 caracteres.',
      ],
      [401, '', 'Tu sesión ya no permite confirmar el cambio. Inicia sesión nuevamente.'],
      [
        403,
        'Solo un Funcionario puede cambiar el estado',
        'Solo un Funcionario puede cambiar el estado',
      ],
    ])(
      'HTTP %s: conserva los errores anteriores y el motivo',
      async (status, message, expected) => {
        const openSnackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
        service.changeStatus.mockReturnValue(
          throwError(
            () =>
              new HttpErrorResponse({
                status: Number(status),
                error: { message },
              }),
          ),
        );
        const dialogRef = await openDialog();
        const textarea = writeReason();
        dialogButton('Confirmar rechazo').click();
        await fixture.whenStable();
        expect(overlay().textContent).toContain(expected);
        expect(textarea.value).toBe(reason);
        expect(service.changeStatus).toHaveBeenCalledTimes(1);
        dialogRef.close();
        await fixture.whenStable();
        expect(openSnackBar).not.toHaveBeenCalled();
      },
    );

    it('mantiene el contador asociado al campo y visible cuando hay errores', async () => {
      const dialogRef = await openDialog();
      const textarea = overlay().querySelector<HTMLTextAreaElement>('textarea')!;
      const counter = overlay().querySelector<HTMLElement>('.status-dialog__counter')!;

      expect(overlay().querySelector('mat-error')).toBeNull();
      expect(counter.textContent?.trim()).toBe('0 / 500');
      expect(textarea.getAttribute('aria-describedby')).toContain(counter.id);
      expect(textarea.maxLength).toBe(500);

      textarea.value = '   ';
      textarea.dispatchEvent(new Event('input'));
      dialogButton('Confirmar rechazo').click();
      await fixture.whenStable();

      const error = overlay().querySelector<HTMLElement>('mat-error')!;
      expect(error.textContent).toContain('Indica un motivo de rechazo que no esté vacío.');
      expect(counter.textContent?.trim()).toBe('3 / 500');
      expect(textarea.getAttribute('aria-describedby')).toContain(counter.id);
      expect(textarea.getAttribute('aria-describedby')).toContain(error.id);
      // El contador va fuera del campo; la ayuda de la plantilla es de otro campo
      expect(textarea.closest('mat-form-field')!.querySelector('mat-hint')).toBeNull();
      expect(service.changeStatus).not.toHaveBeenCalled();
      dialogRef.close();
      await fixture.whenStable();
    });

    it('conserva la variante de rechazo y bloquea campo, controles y cierre durante el envío', async () => {
      service.changeStatus.mockReturnValue(new Subject<Request>());
      const dialogRef = await openDialog();
      const textarea = writeReason();
      const confirm = dialogButton('Confirmar rechazo');
      confirm.click();
      await fixture.whenStable();

      expect(confirm.classList.contains('status-dialog__confirm--reject')).toBe(true);
      expect(confirm.disabled).toBe(true);
      expect(textarea.disabled).toBe(true);
      expect(dialogButton('Cancelar').disabled).toBe(true);
      expect(overlay().querySelector('.status-dialog__spinner')).not.toBeNull();
      expect(dialogRef.disableClose).toBe(true);
      overlay().querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
      overlay()
        .querySelector('mat-dialog-container')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
      await fixture.whenStable();
      expect(TestBed.inject(MatDialog).openDialogs).toContain(dialogRef);
      expect(service.changeStatus).toHaveBeenCalledTimes(1);
      dialogRef.close();
      await fixture.whenStable();
    });

    it.each([404, 409])(
      'HTTP %s: bloquea el reenvío y permite recargar con los filtros actuales',
      async (status) => {
        fixture.componentInstance['filters'].patchValue({
          status: 'INGRESADO',
          from: new Date(2026, 8, 1),
          to: new Date(2026, 8, 30),
        });
        await fixture.whenStable();
        const callsBeforeDialog = service.getRequests.mock.calls.length;
        const response = new Subject<Request>();
        service.changeStatus.mockReturnValue(response);
        const openSnackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
        const dialogRef = await openDialog();
        const textarea = writeReason();

        dialogButton('Confirmar rechazo').click();
        await fixture.whenStable();
        expect(dialogRef.disableClose).toBe(true);
        expect(dialogButton('Cancelar').disabled).toBe(true);
        expect(service.changeStatus).toHaveBeenCalledWith(mine.id, {
          status: 'RECHAZADO',
          rejectionReason: reason.trim(),
        });

        response.error(
          new HttpErrorResponse({
            status,
            error: { message: 'No se puede pasar de RESUELTO a RECHAZADO' },
          }),
        );
        await fixture.whenStable();

        expect(TestBed.inject(MatDialog).openDialogs).toContain(dialogRef);
        expect(overlay().textContent).toContain(
          status === 404
            ? 'El trámite ya no está disponible. Actualiza la lista.'
            : 'No se puede pasar de Resuelto a Rechazado. Actualiza la lista.',
        );
        expect(textarea.value).toBe(reason);
        expect(dialogRef.disableClose).toBe(false);
        expect(dialogButton('Cancelar').disabled).toBe(false);
        expect(overlay().querySelector('button[type="submit"]')).toBeNull();
        const reloadButton = dialogButton('Cerrar y actualizar lista');
        expect(reloadButton.type).toBe('button');
        expect(reloadButton.classList.contains('status-dialog__confirm--reject')).toBe(false);

        textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        overlay()
          .querySelector('form')!
          .dispatchEvent(
            new Event('submit', {
              bubbles: true,
              cancelable: true,
            }),
          );
        dialogRef.componentInstance['submit']();
        await fixture.whenStable();
        expect(service.changeStatus).toHaveBeenCalledTimes(1);
        expect(service.getRequests).toHaveBeenCalledTimes(callsBeforeDialog);

        const result = firstValueFrom(dialogRef.afterClosed());
        service.getRequests.mockReturnValueOnce(throwError(() => new Error('sin red')));
        reloadButton.click();
        expect(await result).toEqual({ kind: 'reload' });
        await fixture.whenStable();

        expect(service.getRequests).toHaveBeenCalledTimes(callsBeforeDialog + 1);
        expect(service.getRequests).toHaveBeenLastCalledWith({
          status: 'INGRESADO',
          from: '2026-09-01',
          to: '2026-09-30',
        });
        expect(service.changeStatus).toHaveBeenCalledTimes(1);
        expect(openSnackBar).not.toHaveBeenCalled();
        expect(text()).toContain(
          'No pudimos cargar la información de trámites. Intenta nuevamente.',
        );
        expect(text()).not.toContain('El cambio se guardó, pero no pudimos actualizar la lista.');
        expect(document.activeElement).toBe(element.querySelector('#requests-list-title'));
      },
    );

    it.each([
      [404, 'Cancelar'],
      [404, 'Escape'],
      [404, 'backdrop'],
      [409, 'Cancelar'],
      [409, 'Escape'],
      [409, 'backdrop'],
    ] as const)('HTTP %s: cerrar con %s cancela sin recargar', async (status, closeWith) => {
      service.changeStatus.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
      const openSnackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
      const dialogRef = await openDialog();
      writeReason();
      dialogButton('Confirmar rechazo').click();
      await fixture.whenStable();
      const result = firstValueFrom(dialogRef.afterClosed());

      if (closeWith === 'Cancelar') {
        dialogButton('Cancelar').click();
      } else if (closeWith === 'Escape') {
        overlay()
          .querySelector('mat-dialog-container')!
          .dispatchEvent(
            new KeyboardEvent('keydown', {
              key: 'Escape',
              keyCode: 27,
              bubbles: true,
            }),
          );
      } else {
        overlay().querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
      }
      expect(await result).toBeUndefined();
      await fixture.whenStable();

      expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(0);
      expect(service.getRequests).toHaveBeenCalledTimes(1);
      expect(service.changeStatus).toHaveBeenCalledTimes(1);
      expect(openSnackBar).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(element.querySelector('#requests-list-title'));
    });

    it.each([0, 500])(
      'HTTP %s: conserva el motivo y permite reintentar el cambio',
      async (status) => {
        const filters = { status: 'INGRESADO' as const, from: new Date(2026, 8, 1), to: null };
        fixture.componentInstance['filters'].patchValue(filters);
        await fixture.whenStable();
        const callsBeforeDialog = service.getRequests.mock.calls.length;
        const saved: Request = { ...mine, status: 'RECHAZADO', rejectionReason: reason.trim() };
        service.changeStatus
          .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status })))
          .mockReturnValueOnce(of(saved));
        const openSnackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
        const dialogRef = await openDialog();
        const textarea = writeReason();
        dialogButton('Confirmar rechazo').click();
        await fixture.whenStable();

        expect(textarea.value).toBe(reason);
        expect(overlay().textContent).toContain('No pudimos confirmar el cambio.');
        expect(overlay().textContent).not.toContain('Cerrar y actualizar lista');
        expect(dialogRef.disableClose).toBe(false);
        expect(dialogButton('Confirmar rechazo').disabled).toBe(false);
        expect(openSnackBar).not.toHaveBeenCalled();

        const result = firstValueFrom(dialogRef.afterClosed());
        service.getRequests.mockReturnValueOnce(throwError(() => new Error('sin red')));
        dialogButton('Confirmar rechazo').click();
        expect(await result).toEqual({ kind: 'saved', request: saved });
        await fixture.whenStable();

        expect(service.changeStatus).toHaveBeenCalledTimes(2);
        expect(service.getRequests).toHaveBeenCalledTimes(callsBeforeDialog + 1);
        expect(openSnackBar).toHaveBeenCalledExactlyOnceWith('Estado actualizado.', undefined, {
          duration: 3000,
        });
        expect(text()).toContain('El cambio se guardó, pero no pudimos actualizar la lista.');
        expect(fixture.componentInstance['requests']()).toEqual([mine, other]);
        expect(fixture.componentInstance['filters'].getRawValue()).toMatchObject(filters);
        expect(service.getRequests).toHaveBeenLastCalledWith({
          status: 'INGRESADO',
          from: '2026-09-01',
        });

        service.getRequests.mockReturnValueOnce(of(page([])));
        fixture.componentInstance['retryFailedLoads']();
        await fixture.whenStable();
        expect(service.getRequests).toHaveBeenCalledTimes(callsBeforeDialog + 2);
        expect(service.getRequests).toHaveBeenLastCalledWith({
          status: 'INGRESADO',
          from: '2026-09-01',
        });
        expect(service.changeStatus).toHaveBeenCalledTimes(2);
        expect(openSnackBar).toHaveBeenCalledTimes(1);
        expect(text()).not.toContain('El cambio se guardó, pero no pudimos actualizar la lista.');
      },
    );
  });

  describe('listado paginado (EP3-48)', () => {
    const settle = async () => {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
    };
    const currentUrl = () => TestBed.inject(Router).url;

    it.each([Role.Vecino, Role.Funcionario])(
      '%s: filtra por tipo y sector, y lo refleja en la URL',
      async (role) => {
        await render(role);

        fixture.componentInstance['filters'].patchValue({
          procedureType: 'alumbrado',
          sector: 'villa-ralco',
        });
        await settle();

        expect(service.getRequests).toHaveBeenLastCalledWith({
          procedureType: 'alumbrado',
          sector: 'villa-ralco',
        });
        expect(currentUrl()).toBe('/?procedureType=alumbrado&sector=villa-ralco');
      },
    );

    it('restaura búsqueda, filtros, orden y página desde la URL compartida', async () => {
      await render(
        Role.Funcionario,
        undefined,
        undefined,
        undefined,
        '/?q=poste&status=EN_GESTION&from=2026-11-01&sort=folio,asc&page=1&size=10',
      );

      expect(service.getRequests).toHaveBeenCalledOnce();
      expect(service.getRequests).toHaveBeenCalledWith({
        q: 'poste',
        status: 'EN_GESTION',
        from: '2026-11-01',
        sort: 'folio,asc',
        page: '1',
        size: '10',
      });
      expect(fixture.componentInstance['search'].value).toBe('poste');
      expect(fixture.componentInstance['filters'].getRawValue()).toMatchObject({
        status: 'EN_GESTION',
        from: new Date(2026, 10, 1),
      });
    });

    it('espera una pausa breve antes de buscar y no consulta por espacios', async () => {
      await render(Role.Vecino);
      vi.useFakeTimers();
      try {
        const calls = service.getRequests.mock.calls.length;

        fixture.componentInstance['search'].setValue('BD-2026');
        vi.advanceTimersByTime(200);
        fixture.componentInstance['search'].setValue('BD-2026-000123');
        vi.advanceTimersByTime(349);
        expect(service.getRequests).toHaveBeenCalledTimes(calls);

        vi.advanceTimersByTime(1);
        expect(service.getRequests).toHaveBeenCalledTimes(calls + 1);
        expect(service.getRequests).toHaveBeenLastCalledWith({ q: 'BD-2026-000123' });

        fixture.componentInstance['search'].setValue('  BD-2026-000123  ');
        vi.advanceTimersByTime(400);
        expect(service.getRequests).toHaveBeenCalledTimes(calls + 1);
      } finally {
        vi.useRealTimers();
      }
    });

    it('cambiar de página conserva los filtros; cambiar un filtro vuelve a la primera página', async () => {
      await render(Role.Funcionario, () =>
        of({ ...page([mine, other]), totalElements: 45, totalPages: 3 }),
      );
      fixture.componentInstance['filters'].patchValue({ status: 'INGRESADO' });
      await settle();

      fixture.componentInstance['changePage']({ pageIndex: 2, pageSize: 20, length: 45 });
      await settle();
      expect(service.getRequests).toHaveBeenLastCalledWith({ status: 'INGRESADO', page: '2' });
      expect(currentUrl()).toBe('/?status=INGRESADO&page=2');

      fixture.componentInstance['filters'].patchValue({ sector: 'ralco' });
      await settle();
      expect(service.getRequests).toHaveBeenLastCalledWith({
        status: 'INGRESADO',
        sector: 'ralco',
      });
    });

    it('muestra el paginador con el total del servidor y el folio en tabla y tarjetas', async () => {
      await render(Role.Vecino, () =>
        of({
          ...page([{ ...mine, folio: 'BD-2026-000123' }, other]),
          totalElements: 57,
          totalPages: 3,
        }),
      );

      expect(element.querySelector('mat-paginator')).not.toBeNull();
      expect(element.querySelector('.requests__total')?.textContent).toContain('57 trámites');
      expect(
        Array.from(element.querySelectorAll('td.mat-column-tipo .requests__folio'), (cell) =>
          cell.textContent?.trim(),
        ),
      ).toEqual(['BD-2026-000123', 'Sin folio']);
      expect(element.querySelector('.requests__cards')?.textContent).toContain('BD-2026-000123');
    });

    it('ordena al pulsar el encabezado de la columna y vuelve a la primera página', async () => {
      await render(Role.Vecino, undefined, undefined, undefined, '/?page=2');

      element
        .querySelector<HTMLElement>('th.mat-column-tipo .mat-sort-header-container')
        ?.click();
      await settle();

      expect(service.getRequests).toHaveBeenLastCalledWith({ sort: 'folio,asc' });
      expect(currentUrl()).toBe('/?sort=folio,asc');
    });

    it('una página fuera de rango salta a la última con resultados', async () => {
      let call = 0;
      await render(
        Role.Funcionario,
        () =>
          call++ === 0
            ? of({ ...page([]), page: 9, totalElements: 30, totalPages: 2 })
            : of({ ...page([mine]), page: 1, totalElements: 30, totalPages: 2 }),
        undefined,
        undefined,
        '/?page=9',
      );
      await settle();

      expect(service.getRequests).toHaveBeenLastCalledWith({ page: '1' });
      expect(text()).toContain('Rama sobre el cable');
    });

    it('sin coincidencias ofrece limpiar búsqueda y filtros', async () => {
      await render(Role.Vecino, () => of(page([])), undefined, undefined, '/?q=xyz&sector=ralco');

      expect(text()).toContain('Ningún trámite coincide con la búsqueda o los filtros.');
      Array.from(element.querySelectorAll('button'))
        .find((button) => button.textContent?.trim() === 'Limpiar búsqueda y filtros')
        ?.click();
      await settle();

      expect(service.getRequests).toHaveBeenLastCalledWith({});
      expect(fixture.componentInstance['search'].value).toBe('');
      expect(currentUrl()).toBe('/');
    });

    it('una navegación externa a /tramites sin parámetros reinicia la vista', async () => {
      await render(Role.Funcionario, undefined, undefined, undefined, '/?status=RESUELTO');

      await TestBed.inject(Router).navigateByUrl('/');
      await settle();

      expect(service.getRequests).toHaveBeenLastCalledWith({});
      expect(fixture.componentInstance['filters'].controls.status.value).toBe('');
    });
  });

  describe('exportación CSV (EP3-70)', () => {
    const exportButton = () =>
      Array.from(element.querySelectorAll<HTMLButtonElement>('app-request-export button')).find(
        (button) => button.textContent?.includes('Exportar CSV'),
      );

    let spies: { mockRestore: () => void }[] = [];

    beforeEach(() => {
      spies = [
        vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:csv'),
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined),
      ];
    });

    afterEach(() => spies.forEach((spy) => spy.mockRestore()));

    it.each([Role.Vecino, Role.Funcionario, Role.Admin, Role.Auditor])(
      '%s: exporta con los filtros de la URL, sin página ni tamaño',
      async (role) => {
        await render(
          role,
          undefined,
          undefined,
          undefined,
          '/?q=poste&status=EN_GESTION&sort=folio,asc&page=1&size=10',
        );

        exportButton()!.click();
        await fixture.whenStable();

        expect(service.exportRequests).toHaveBeenCalledWith({
          q: 'poste',
          status: 'EN_GESTION',
          sort: 'folio,asc',
        });
      },
    );

    it('al Vecino no le envía la bandeja aunque venga en la URL', async () => {
      await render(Role.Vecino, undefined, undefined, undefined, '/?assignee=me&sector=ralco');

      exportButton()!.click();
      await fixture.whenStable();

      expect(service.exportRequests).toHaveBeenCalledWith({ sector: 'ralco' });
    });

    it('el Funcionario exporta su bandeja', async () => {
      await render(Role.Funcionario, undefined, undefined, undefined, '/?assignee=me');

      exportButton()!.click();
      await fixture.whenStable();

      expect(service.exportRequests).toHaveBeenCalledWith({ assignee: 'me' });
    });

    it('sin resultados no ofrece exportar', async () => {
      await render(Role.Funcionario, () => of(page([])));

      expect(exportButton()).toBeUndefined();
    });

    it('mientras carga por primera vez no ofrece exportar', async () => {
      await render(Role.Funcionario, () => new Subject<Page<Request>>());

      expect(exportButton()).toBeUndefined();
    });

    it('sobre 5.000 trámites lo bloquea con el motivo', async () => {
      await render(Role.Admin, () => of({ ...page([mine]), totalElements: 6412, totalPages: 321 }));

      expect(exportButton()!.getAttribute('aria-disabled')).toBe('true');
      expect(text()).toContain(
        'Son más de 5.000 trámites. Filtra por fecha o estado para exportar.',
      );
    });
  });

  describe('asignación y bandeja (EP3-47)', () => {
    const settle = async () => {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
    };
    const unassigned: Request = {
      ...mine,
      id: 'sin-responsable',
      hasAssignee: false,
      assigneeId: null,
      assigneeName: null,
    };
    const ofColleague: Request = {
      ...mine,
      id: 'de-ana',
      hasAssignee: true,
      assigneeId: 'oid-ana',
      assigneeName: 'Ana Huenchullán Rivas',
    };
    const actionTexts = () =>
      Array.from(element.querySelectorAll('td.mat-column-acciones'), (cell) =>
        cell.textContent?.replace(/\s+/g, ' ').trim(),
      );
    const assigneeTexts = () =>
      Array.from(element.querySelectorAll('td.mat-column-responsable .assignee__name'), (cell) =>
        cell.textContent?.replace(/\s+/g, ' ').trim(),
      );
    const queueLabels = () =>
      Array.from(element.querySelectorAll('app-request-queue .queue .mat-button-toggle-label-content'), (label) =>
        label.textContent?.replace(/\s+/g, ' ').trim(),
      );

    it('Funcionario: el responsable se ve en la fila y la acción depende de quién lo atiende', async () => {
      service.take = vi.fn();
      await render(Role.Funcionario, () => of(page([mine, unassigned, ofColleague])));

      expect(assigneeTexts()).toEqual([
        'Pedro Levi Manquepi Tú(tú)',
        'Sin asignar',
        'Ana Huenchullán Rivas',
      ]);
      const actions = actionTexts();
      expect(actions[1]).toContain('Tomar');
      expect(actions[2]).toContain('Solo lectura');
      expect(actions[0]).not.toContain('Tomar');
    });

    it('Funcionario: tomar avisa con el folio, recarga y muestra el spinner solo en esa fila', async () => {
      const response = new Subject<Request>();
      await render(Role.Funcionario, () => of(page([{ ...unassigned, folio: 'BD-2026-000401' }])));
      Object.assign(service, { take: vi.fn(() => response) });
      const openSnackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
      const calls = service.getRequests.mock.calls.length;

      const takeButton = [...element.querySelectorAll<HTMLButtonElement>('td button')].find(
        (button) => button.textContent?.includes('Tomar'),
      )!;
      takeButton.click();
      await fixture.whenStable();
      expect(takeButton.disabled).toBe(true);
      expect(takeButton.getAttribute('aria-label')).toBe('Tomando el trámite BD-2026-000401');

      response.next({ ...unassigned, ...mine, folio: 'BD-2026-000401' });
      response.complete();
      await settle();

      expect(openSnackBar).toHaveBeenCalledWith(
        'Tomaste el trámite BD-2026-000401. Ahora eres responsable.',
        undefined,
        { duration: 4000 },
      );
      expect(service.getRequests).toHaveBeenCalledTimes(calls + 1);
    });

    it('Funcionario: si otra persona tomó el trámite lo explica y recarga', async () => {
      await render(Role.Funcionario, () => of(page([unassigned])));
      Object.assign(service, {
        take: vi.fn(() =>
          throwError(
            () =>
              new HttpErrorResponse({
                status: 409,
                error: { message: 'El tramite ya tiene responsable' },
              }),
          ),
        ),
      });
      const openSnackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
      const calls = service.getRequests.mock.calls.length;

      [...element.querySelectorAll<HTMLButtonElement>('td button')]
        .find((button) => button.textContent?.includes('Tomar'))!
        .click();
      await settle();

      expect(openSnackBar).toHaveBeenCalledWith(
        'Otra persona tomó este trámite. Actualizamos la información.',
        undefined,
        { duration: 5000 },
      );
      expect(service.getRequests).toHaveBeenCalledTimes(calls + 1);
    });

    it('Funcionario: el responsable reasigna desde el menú de acciones', async () => {
      await render(
        Role.Funcionario,
        () => of(page([mine])),
        () =>
          of({
            INGRESADO: ['ADMITIDO', 'RECHAZADO'],
            ADMITIDO: [],
            EN_GESTION: [],
            EN_TERRENO: [],
            RESUELTO: [],
            RECHAZADO: [],
          }),
      );
      const open = vi.spyOn(TestBed.inject(MatDialog), 'open');

      element
        .querySelector<HTMLButtonElement>('td [aria-label="Más acciones para el trámite propio"]')!
        .click();
      await fixture.whenStable();
      menuAction('Reasignar').click();
      await fixture.whenStable();

      expect(open).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          data: expect.objectContaining({ request: mine, currentUserId: 'funcionario-actual' }),
        }),
      );
      TestBed.inject(MatDialog).closeAll();
    });

    it('Funcionario: la bandeja filtra por mis asignados y sin asignar, y queda en la URL', async () => {
      await render(Role.Funcionario);

      expect(queueLabels()).toEqual(['inbox Todos', 'person Mis asignados', 'person_off Sin asignar']);
      [...element.querySelectorAll<HTMLButtonElement>('app-request-queue button')][1].click();
      await settle();

      expect(service.getRequests).toHaveBeenLastCalledWith({ assignee: 'me' });
      expect(TestBed.inject(Router).url).toBe('/?assignee=me');
    });

    it('el enlace de /inicio llega con la situación: open va al GET y cuenta como filtro', async () => {
      await render(
        Role.Funcionario,
        undefined,
        undefined,
        undefined,
        '/?assignee=me&open=true&sort=createdAt,asc',
      );

      expect(service.getRequests).toHaveBeenLastCalledWith({
        assignee: 'me',
        open: 'true',
        sort: 'createdAt,asc',
      });
      expect(element.querySelector('.filter-panel__count')?.textContent).toContain('1');

      // Un estado de la otra situación daría siempre una lista vacía: se limpia al elegir la situación
      const filters = fixture.componentInstance['filters'];
      filters.patchValue({ open: '', status: 'RESUELTO' });
      await fixture.whenStable();
      filters.patchValue({ open: 'true' });
      await fixture.whenStable();
      expect(filters.controls.status.value).toBe('');
      expect(service.getRequests).toHaveBeenLastCalledWith({
        assignee: 'me',
        open: 'true',
        sort: 'createdAt,asc',
      });
    });

    const contactToggle = () =>
      element.querySelector<HTMLButtonElement>('app-request-queue .contact button')!;
    const emptyButton = (label: string) =>
      [...element.querySelectorAll<HTMLButtonElement>('.requests__empty-state button')].find(
        (button) => button.textContent?.trim() === label,
      )!;

    it('Funcionario: contacto pendiente se combina con la bandeja y queda en la URL', async () => {
      await render(Role.Funcionario, undefined, undefined, undefined, '/?assignee=me&page=2');

      expect(contactToggle().getAttribute('aria-pressed')).toBe('false');
      contactToggle().click();
      await settle();

      expect(service.getRequests).toHaveBeenLastCalledWith({ assignee: 'me', contactDue: 'true' });
      expect(TestBed.inject(Router).url).toBe('/?assignee=me&contactDue=true');
      expect(contactToggle().getAttribute('aria-pressed')).toBe('true');

      contactToggle().click();
      await settle();
      expect(service.getRequests).toHaveBeenLastCalledWith({ assignee: 'me' });
    });

    it('Admin: llega con contacto pendiente desde la URL', async () => {
      await render(Role.Admin, undefined, undefined, undefined, '/?contactDue=true');

      expect(service.getRequests).toHaveBeenLastCalledWith({ contactDue: 'true' });
      expect(contactToggle().getAttribute('aria-pressed')).toBe('true');
    });

    it('contacto pendiente sin resultados lo dice según la bandeja y permite quitarlo', async () => {
      await render(
        Role.Funcionario,
        () => of(page([])),
        undefined,
        undefined,
        '/?assignee=me&contactDue=true',
      );

      expect(text()).toContain('No hay contactos pendientes entre tus asignados.');
      emptyButton('Quitar filtro').click();
      await settle();

      expect(service.getRequests).toHaveBeenLastCalledWith({ assignee: 'me' });
    });

    it('contacto pendiente con otros filtros no afirma que no quede ninguno, y limpiar lo quita', async () => {
      await render(
        Role.Funcionario,
        () => of(page([])),
        undefined,
        undefined,
        '/?assignee=none&contactDue=true&sector=ralco',
      );

      expect(text()).toContain('No hay contactos pendientes con la búsqueda o los filtros actuales.');
      emptyButton('Limpiar búsqueda y filtros').click();
      await settle();

      expect(service.getRequests).toHaveBeenLastCalledWith({ assignee: 'none' });
    });

    it('"Limpiar filtros" del panel también quita contacto pendiente', async () => {
      await render(Role.Auditor, undefined, undefined, undefined, '/?contactDue=true&status=INGRESADO');

      element.querySelector<HTMLButtonElement>('.filters__clear')!.click();
      await settle();

      expect(service.getRequests).toHaveBeenLastCalledWith({});
      expect(contactToggle().getAttribute('aria-pressed')).toBe('false');
    });

    it('bandeja vacía de mis asignados invita a tomar uno sin asignar', async () => {
      await render(Role.Funcionario, () => of(page([])), undefined, undefined, '/?assignee=me');

      expect(text()).toContain('No tienes trámites asignados.');
      [...element.querySelectorAll<HTMLButtonElement>('.requests__empty-state button')][0].click();
      await settle();

      expect(service.getRequests).toHaveBeenLastCalledWith({ assignee: 'none' });
    });

    it('"Nuevo trámite" del inicio deja el foco en el formulario de alta', async () => {
      await render(Role.Vecino, undefined, undefined, undefined, '/#nuevo-tramite');
      await fixture.whenStable();

      expect(document.activeElement?.id).toBe('new-request-title');
    });

    it('Admin: asigna o reasigna desde la fila, sin "Mis asignados"', async () => {
      await render(Role.Admin, () => of(page([unassigned, ofColleague])));

      expect(queueLabels()).toEqual(['inbox Todos', 'person_off Sin asignar']);
      const actions = actionTexts();
      expect(actions[0]).toContain('Asignar');
      expect(actions[1]).toContain('Reasignar');
      expect(element.querySelector('.requests__card')).toBeNull();
      expect(element.querySelector('#new-request-title')).toBeNull();
    });

    it('Auditor: ve el responsable y la bandeja, sin columna de acciones', async () => {
      await render(Role.Auditor, () => of(page([unassigned, ofColleague])));

      expect(headers()).not.toContain('Acciones');
      expect(headers()).toContain('Responsable');
      expect(element.querySelector('app-request-actions')).toBeNull();
      expect(element.querySelector('#new-request-title')).toBeNull();
      expect(queueLabels()).toEqual(['inbox Todos', 'person_off Sin asignar']);
    });

    it('Vecino: no ve responsable ni filtros rápidos, y assignee o contactDue en la URL se ignoran', async () => {
      await render(Role.Vecino, undefined, undefined, undefined, '/?assignee=none&contactDue=true');

      expect(service.getRequests).toHaveBeenCalledWith({});
      expect(element.querySelector('app-request-queue')).toBeNull();
      expect(headers()).not.toContain('Responsable');
      expect(text()).not.toContain('Pedro Levi Manquepi');
    });

    it('Ver más aparece solo para descripciones largas y abre el texto completo', async () => {
      const long = { ...mine, description: 'Rama caída '.repeat(12).trim() };
      await render(Role.Vecino, () => of(page([long, other])));

      const buttons = [
        ...element.querySelectorAll<HTMLButtonElement>('.requests__table .description__more'),
      ];
      expect(buttons).toHaveLength(1);
      expect(buttons[0].getAttribute('aria-label')).toBe(
        'Ver más de la descripción del trámite propio',
      );
      buttons[0].click();
      await fixture.whenStable();
      expect(TestBed.inject(OverlayContainer).getContainerElement().textContent).toContain(
        long.description,
      );
      TestBed.inject(MatDialog).closeAll();
    });
  });
});
