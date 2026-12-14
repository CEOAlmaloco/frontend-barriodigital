import { HttpClient, HttpHeaders, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';

import { rateLimitInterceptor, rateLimitMessage } from './rate-limit.interceptor';

describe('rateLimitInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  const open = vi.fn();

  beforeEach(() => {
    open.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([rateLimitInterceptor])),
        provideHttpClientTesting(),
        { provide: MatSnackBar, useValue: { open } },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('en 429 explica cuándo reintentar según Retry-After y deja pasar el error', async () => {
    let status = 0;
    http.get('/api/requests').subscribe({ error: (error) => (status = error.status) });

    controller
      .expectOne('/api/requests')
      .flush('', { status: 429, statusText: 'Too Many Requests', headers: new HttpHeaders({ 'Retry-After': '42' }) });

    expect(status).toBe(429);
    await vi.waitFor(() => expect(open).toHaveBeenCalledWith(rateLimitMessage(42), 'Cerrar', { duration: 10_000 }));
  });

  it('sin Retry-After legible usa la ventana de un minuto', async () => {
    http.get('/api/requests').subscribe({ error: () => undefined });

    controller.expectOne('/api/requests').flush('', { status: 429, statusText: 'Too Many Requests' });

    await vi.waitFor(() => expect(open).toHaveBeenCalledWith(rateLimitMessage(60), 'Cerrar', { duration: 10_000 }));
  });

  it('no avisa en otros errores', async () => {
    http.get('/api/requests').subscribe({ error: () => undefined });

    controller.expectOne('/api/requests').flush('', { status: 503, statusText: 'Service Unavailable' });

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(open).not.toHaveBeenCalled();
  });

  it('en el segundo singular no pluraliza', () => {
    expect(rateLimitMessage(1)).toContain('1 segundo.');
    expect(rateLimitMessage(2)).toContain('2 segundos.');
  });
});