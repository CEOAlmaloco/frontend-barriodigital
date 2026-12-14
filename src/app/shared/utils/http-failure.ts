import { HttpErrorResponse } from '@angular/common/http';

export type FailureKind = 'unavailable' | 'forbidden' | 'offline' | 'generic';

/**
 * 503 lo responde el BFF cuando el servicio de destino no contesta (EP3-44); 403, cuando el rol no alcanza.
 * Un status 0 sin red es "sin conexión"; con red es un CORS o un corte del servidor, y queda como genérico.
 */
export function failureKind(error: unknown, online = navigatorOnline()): FailureKind {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 503) return 'unavailable';
    if (error.status === 403) return 'forbidden';
    if (error.status === 0 && !online) return 'offline';
  }
  return 'generic';
}

function navigatorOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine;
}
