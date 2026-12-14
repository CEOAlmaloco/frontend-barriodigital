import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/**
 * Estado de la red según el navegador. `online` en true no garantiza llegar al BFF; en false sí indica que no
 * hay red, así que la interfaz lo avisa en vez de mostrar errores de carga sin causa.
 */
@Injectable({ providedIn: 'root' })
export class ConnectivityService {
  private readonly view = inject(DOCUMENT).defaultView;

  readonly online = signal(this.view?.navigator.onLine ?? true);

  constructor() {
    const view = this.view;
    if (!view) return;
    const update = () => this.online.set(view.navigator.onLine);
    view.addEventListener('online', update);
    view.addEventListener('offline', update);
    inject(DestroyRef).onDestroy(() => {
      view.removeEventListener('online', update);
      view.removeEventListener('offline', update);
    });
  }
}
