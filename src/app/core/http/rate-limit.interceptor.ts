import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, throwError } from 'rxjs';

/** Espera que se muestra si el servidor no informa `Retry-After` (la ventana del límite es de un minuto). */
export const DEFAULT_RETRY_SECONDS = 60;
const MAX_SNACKBAR_MS = 10_000;

/** Segundos hasta poder reintentar: `Retry-After` en segundos, o el valor por defecto si falta o no es válido. */
export function retryAfterSeconds(error: HttpErrorResponse): number {
  const seconds = Number.parseInt(error.headers?.get('Retry-After') ?? '', 10);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : DEFAULT_RETRY_SECONDS;
}

/** Texto para el usuario cuando el servidor corta por exceso de solicitudes (429). */
export function rateLimitMessage(seconds: number): string {
  return `Hiciste demasiadas solicitudes seguidas. Reintenta en ${seconds} ${seconds === 1 ? 'segundo' : 'segundos'}.`;
}

/**
 * Avisa de forma global cuando el BFF responde 429 (EP3.5-07) y deja el error seguir su camino: cada pantalla
 * conserva su propio estado de error y el usuario sabe cuándo volver a intentar.
 */
export const rateLimitInterceptor: HttpInterceptorFn = (request, next) => {
  const snackBar = inject(MatSnackBar);
  return next(request).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 429) {
        const seconds = retryAfterSeconds(error);
        snackBar.open(rateLimitMessage(seconds), 'Cerrar', {
          duration: Math.min(seconds * 1000, MAX_SNACKBAR_MS),
        });
      }
      return throwError(() => error);
    }),
  );
};