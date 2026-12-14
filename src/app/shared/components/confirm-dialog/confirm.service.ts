import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Observable, map } from 'rxjs';

import { ConfirmDialogComponent, ConfirmOptions } from './confirm-dialog.component';

/**
 * Pide confirmación antes de una acción destructiva o difícil de deshacer. Emite true solo si la persona
 * confirma; Escape, el fondo y «Cancelar» emiten false. Al cerrar, el foco vuelve al control que la abrió.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly dialog = inject(MatDialog);

  confirm(options: ConfirmOptions): Observable<boolean> {
    return this.dialog
      .open<ConfirmDialogComponent, ConfirmOptions, boolean>(ConfirmDialogComponent, {
        data: options,
        width: '440px',
        maxWidth: 'calc(100vw - 32px)',
        autoFocus: 'first-heading',
        restoreFocus: true,
        role: 'alertdialog',
      })
      .afterClosed()
      .pipe(map((confirmed) => confirmed === true));
  }
}
