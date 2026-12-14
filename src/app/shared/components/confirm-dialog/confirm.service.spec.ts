import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DEFAULT_OPTIONS, MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';

import { ConfirmService } from './confirm.service';

describe('ConfirmService', () => {
  let service: ConfirmService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: MAT_DIALOG_DEFAULT_OPTIONS,
          useValue: { enterAnimationDuration: 0, exitAnimationDuration: 0 },
        },
      ],
    });
    service = TestBed.inject(ConfirmService);
  });

  afterEach(() => TestBed.inject(MatDialog).closeAll());

  function dialogButton(label: string): HTMLButtonElement {
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('mat-dialog-actions button')];
    return buttons.find((button) => button.textContent?.trim() === label)!;
  }

  async function open(destructive = true): Promise<{ result: Promise<boolean> }> {
    const result = firstValueFrom(
      service.confirm({
        title: '¿Desactivar «Bache en calzada»?',
        message: 'No se podrá elegir en trámites nuevos.',
        confirmLabel: 'Desactivar',
        destructive,
      }),
    );
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
    return { result };
  }

  it('dice qué pasará y emite true al confirmar', async () => {
    const { result } = await open();

    expect(document.querySelector('[mat-dialog-title]')?.textContent).toContain(
      '¿Desactivar «Bache en calzada»?',
    );
    expect(document.querySelector('mat-dialog-container')?.getAttribute('role')).toBe(
      'alertdialog',
    );
    const confirm = dialogButton('Desactivar');
    expect(confirm.classList).toContain('confirm__destructive');

    confirm.click();
    expect(await result).toBe(true);
  });

  it('emite false al cancelar', async () => {
    const { result } = await open(false);

    expect(dialogButton('Desactivar').classList).not.toContain('confirm__destructive');
    dialogButton('Cancelar').click();
    expect(await result).toBe(false);
  });
});
