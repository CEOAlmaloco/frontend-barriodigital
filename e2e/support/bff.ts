import { Page, Route } from '@playwright/test';

/** Mismo origen que bffBaseUrl de environment.e2e.ts. */
export const BFF = 'https://bff.e2e.test';

/** Fuentes del BFF que una prueba puede hacer fallar por separado. */
export type BffSource = 'requests' | 'catalog' | 'report' | 'audit';

export interface BffOptions {
  /** Status con que responde cada fuente caída; las demás responden normal. */
  fail?: Partial<Record<BffSource, number>>;
  /** Latencia por respuesta, para medir con red lenta: Playwright no limita las respuestas simuladas. */
  latencyMs?: number;
}

const now = Date.parse('2026-12-14T12:00:00Z');
const iso = (hoursAgo: number) => new Date(now - hoursAgo * 3_600_000).toISOString();

const catalog = [
  {
    value: 'bache',
    label: 'Bache en calzada',
    active: true,
    dailyQuota: null,
    remainingQuota: null,
    slaBusinessDays: 5,
  },
  {
    value: 'alumbrado',
    label: 'Alumbrado público',
    active: true,
    dailyQuota: 20,
    remainingQuota: 12,
    slaBusinessDays: 3,
  },
  {
    value: 'aseo',
    label: 'Aseo y ornato',
    active: false,
    dailyQuota: null,
    remainingQuota: null,
    slaBusinessDays: null,
  },
];

const request = (index: number, status: string, overrides: Record<string, unknown> = {}) => ({
  id: `req-${index}`,
  title: 'Trámite',
  description:
    index === 2
      ? 'Luminaria apagada frente a la plaza del sector norte, junto al paradero de la avenida principal, desde hace una semana.'
      : 'Bache profundo que obliga a los vehículos a invadir la pista contraria.',
  procedureType: index === 2 ? 'alumbrado' : 'bache',
  procedureLabel: index === 2 ? 'Alumbrado público' : 'Bache en calzada',
  address: `Los Aromos ${1400 + index}`,
  status,
  rejectionReason: status === 'RECHAZADO' ? 'Corresponde a una vía concesionada.' : null,
  createdAt: iso(index * 20),
  updatedAt: iso(index * 10),
  solicitanteId: 'e2e-vecino',
  solicitanteNombre: 'Camila Torres',
  sector: 'pitril',
  locationReference: null,
  latitude: index === 1 ? -37.91 : null,
  longitude: index === 1 ? -71.3 : null,
  locationPrecision: index === 1 ? 'EXACTO' : null,
  hasAttachment: false,
  folio: `BD-2026-${String(index).padStart(6, '0')}`,
  solicitanteEmail: 'camila.torres@correo.example',
  hasAssignee: index !== 3,
  assigneeId: index !== 3 ? 'e2e-funcionario' : null,
  assigneeName: index !== 3 ? 'Marcela Rojas' : null,
  slaBusinessDays: 5,
  satisfactionScore: null,
  satisfactionComment: null,
  ...overrides,
});

const requests = [
  request(1, 'EN_TERRENO'),
  request(2, 'EN_GESTION'),
  request(3, 'INGRESADO'),
  request(4, 'RECHAZADO'),
];

const page = <T>(content: T[]) => ({
  content,
  page: 0,
  size: 20,
  totalElements: content.length,
  totalPages: 1,
});

const activity = {
  requestId: 'req-1',
  eventos: [
    {
      id: 'ev-1',
      occurredAt: iso(20),
      kind: 'CREADO',
      visibility: 'PUBLICO',
      actorId: 'e2e-vecino',
      actorName: 'Camila Torres',
      actorRole: 'Vecino',
      summary: 'Trámite ingresado',
      fromStatus: null,
      toStatus: 'INGRESADO',
      reason: null,
      channel: null,
      result: null,
      note: null,
      nextAttemptAt: null,
    },
    {
      id: 'ev-2',
      occurredAt: iso(8),
      kind: 'ESTADO',
      visibility: 'PUBLICO',
      actorId: 'e2e-funcionario',
      actorName: 'Marcela Rojas',
      actorRole: 'Funcionario',
      summary: 'Cambio de estado',
      fromStatus: 'INGRESADO',
      toStatus: 'EN_TERRENO',
      reason: null,
      channel: null,
      result: null,
      note: 'Cuadrilla programada para el 15 de diciembre entre 9:00 y 13:00.',
      nextAttemptAt: null,
    },
  ],
  tiempos: {
    primeraAtencionSegundos: 3600,
    primeraAsignacionSegundos: 7200,
    gestionMunicipalSegundos: 43200,
    desdeElIngresoSegundos: 72000,
    totalResolucionSegundos: null,
    etapas: [],
    noCalculado: [],
  },
  contacto: null,
  limites: [],
};

const series = (points: number) => ({
  bucket: 'HOUR',
  points: Array.from({ length: points }, (_, i) => ({
    bucketStart: iso(points - i),
    count: (i * 7) % 5,
  })),
});

const kpis = {
  range: 'last24h',
  requestsOverTime: series(24),
  activeByStatus: { INGRESADO: 4, ADMITIDO: 2, EN_GESTION: 6, EN_TERRENO: 3 },
  averageResolutionHours: 30.5,
  resolvedCount: 12,
  slaCompliance: { rate: 0.83, onTime: 10, late: 2 },
  lastEventAt: iso(1),
};

const topProcedures = {
  range: 'last24h',
  items: [
    { procedureType: 'bache', procedureLabel: 'Bache en calzada', count: 9 },
    { procedureType: 'alumbrado', procedureLabel: 'Alumbrado público', count: 5 },
  ],
  lastEventAt: iso(1),
};

const mapPoints = {
  range: 'last7d',
  items: [
    {
      requestId: 'req-1',
      folio: 'BD-2026-000001',
      latitude: -37.91,
      longitude: -71.3,
      status: 'EN_TERRENO',
      procedureType: 'bache',
      procedureLabel: 'Bache en calzada',
      sector: 'pitril',
    },
  ],
  locatedTotal: 1,
  withoutLocation: 3,
  bySector: [{ sector: 'pitril', count: 4 }],
  lastEventAt: iso(1),
};

const auditEvents = page([
  {
    eventId: 'au-1',
    eventType: 'request.status-changed',
    occurredAt: iso(8),
    producer: 'ms-barriodigital-requests',
    actor: { id: 'e2e-funcionario', name: 'Marcela Rojas', role: 'Funcionario', sourceIp: null },
    resourceType: 'request',
    resourceId: 'req-1',
    requestId: 'req-1',
    folio: 'BD-2026-000001',
    sequence: 2,
    summary: 'Cambio de estado',
    details: { fromStatus: 'INGRESADO', toStatus: 'EN_TERRENO' },
  },
  {
    eventId: 'au-2',
    eventType: 'procedure-type.updated',
    occurredAt: iso(30),
    producer: 'ms-barriodigital-catalog',
    actor: {
      id: 'e2e-admin',
      name: 'Administrador de prueba',
      role: 'Admin',
      sourceIp: '10.0.0.12',
    },
    resourceType: 'procedure-type',
    resourceId: 'aseo',
    requestId: null,
    folio: null,
    sequence: null,
    summary: 'Tipo de trámite actualizado',
    details: {
      before: { label: 'Aseo y ornato', active: true },
      after: { label: 'Aseo y ornato', active: false },
    },
  },
]);

function respond(path: string, search: URLSearchParams): unknown {
  if (path === '/api/catalog/procedures') return catalog;
  if (path === '/api/requests/meta/transitions') {
    return {
      INGRESADO: ['ADMITIDO', 'RECHAZADO'],
      ADMITIDO: ['EN_GESTION'],
      EN_GESTION: ['EN_TERRENO', 'RESUELTO'],
      EN_TERRENO: ['RESUELTO'],
    };
  }
  if (path === '/api/requests/assignees') return [{ id: 'e2e-funcionario', name: 'Marcela Rojas' }];
  if (path === '/api/requests/duplicates' || /\/duplicates$/.test(path)) return [];
  if (path === '/api/requests/me/notification-preferences') return { email: true };
  if (/^\/api\/requests\/[^/]+\/actividad$/.test(path)) return activity;
  if (/^\/api\/requests\/[^/]+$/.test(path)) {
    return requests.find((item) => path.endsWith(`/${item.id}`)) ?? requests[0];
  }
  if (path === '/api/requests')
    return page(search.get('assignee') === 'none' ? [requests[2]] : requests);
  if (path === '/api/report/kpis') return kpis;
  if (path === '/api/report/top-procedures') return topProcedures;
  if (path === '/api/report/map-points') return mapPoints;
  if (path === '/api/report/sla/batch') {
    const ids = search.getAll('requestId').flatMap((value) => value.split(','));
    return {
      items: ids.map((requestId, i) => ({
        requestId,
        slaStatus: i === 0 ? 'POR_VENCER' : 'DENTRO_DE_PLAZO',
        dueDate: '2026-12-16',
      })),
      lastEventAt: iso(1),
    };
  }
  if (path === '/api/report/sla') return { ...page([]), lastEventAt: iso(1) };
  if (path === '/api/audit/events' || path === '/api/audit/timeline') return auditEvents;
  return null;
}

function sourceOf(path: string): BffSource | null {
  if (path.startsWith('/api/catalog')) return 'catalog';
  if (path.startsWith('/api/requests')) return 'requests';
  if (path.startsWith('/api/report')) return 'report';
  if (path.startsWith('/api/audit')) return 'audit';
  return null;
}

/** BFF simulado con datos ficticios. Un GET sin respuesta definida devuelve 404, para no esconder llamadas nuevas. */
export async function mockBff(page: Page, options: BffOptions = {}): Promise<void> {
  await page.route(`${BFF}/**`, async (route: Route) => {
    const url = new URL(route.request().url());
    if (options.latencyMs) await new Promise((resolve) => setTimeout(resolve, options.latencyMs));
    const source = sourceOf(url.pathname);
    const failure = source ? options.fail?.[source] : undefined;
    if (failure) {
      await route.fulfill({ status: failure, json: { message: 'Servicio no disponible' } });
      return;
    }
    const body = route.request().method() === 'GET' ? respond(url.pathname, url.searchParams) : {};
    await route.fulfill(body === null ? { status: 404, json: {} } : { json: body });
  });
}
