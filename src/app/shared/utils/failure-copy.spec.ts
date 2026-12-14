import { failureCopy } from './failure-copy';

const subject = {
  unavailable: 'Los reportes no están disponibles',
  forbidden: 'No tienes acceso a los reportes',
  generic: 'No pudimos cargar los reportes',
};

describe('failureCopy', () => {
  it('usa el título de la vista y ofrece reintentar salvo sin permiso', () => {
    expect(failureCopy('unavailable', subject)).toEqual({
      icon: 'cloud_off',
      heading: 'Los reportes no están disponibles',
      message: 'El servicio no responde. Inténtalo en unos minutos.',
      retry: true,
    });
    expect(failureCopy('forbidden', subject)).toMatchObject({ icon: 'lock', retry: false });
    expect(failureCopy('generic', subject)).toMatchObject({
      heading: 'No pudimos cargar los reportes',
      retry: true,
    });
  });

  it('sin conexión tiene un texto común a todas las vistas', () => {
    expect(failureCopy('offline', subject)).toMatchObject({
      icon: 'wifi_off',
      heading: 'Sin conexión a internet',
      retry: true,
    });
  });

  it('la vista puede reemplazar cada mensaje', () => {
    const copy = failureCopy('forbidden', {
      ...subject,
      forbiddenMessage: 'Tu rol no permite administrar esta información.',
    });
    expect(copy.message).toBe('Tu rol no permite administrar esta información.');
  });
});
