import { FailureKind } from './http-failure';

export interface FailureCopy {
  icon: string;
  heading: string;
  message: string;
  retry: boolean;
}

/** Títulos propios de cada vista; los mensajes tienen un texto común que la vista puede reemplazar. */
export interface FailureSubject {
  unavailable: string;
  forbidden: string;
  generic: string;
  unavailableMessage?: string;
  forbiddenMessage?: string;
  genericMessage?: string;
}

/** Texto de una fuente sin datos según la causa: servicio caído, sin permiso, sin conexión u otro error. */
export function failureCopy(kind: FailureKind, subject: FailureSubject): FailureCopy {
  switch (kind) {
    case 'unavailable':
      return {
        icon: 'cloud_off',
        heading: subject.unavailable,
        message:
          subject.unavailableMessage ?? 'El servicio no responde. Inténtalo en unos minutos.',
        retry: true,
      };
    case 'forbidden':
      return {
        icon: 'lock',
        heading: subject.forbidden,
        message: subject.forbiddenMessage ?? 'Tu rol no permite consultar esta información.',
        retry: false,
      };
    case 'offline':
      return {
        icon: 'wifi_off',
        heading: 'Sin conexión a internet',
        message: 'Revisa tu conexión y reintenta cuando vuelva.',
        retry: true,
      };
    default:
      return {
        icon: 'cloud_off',
        heading: subject.generic,
        message: subject.genericMessage ?? 'Revisa tu conexión e inténtalo de nuevo.',
        retry: true,
      };
  }
}
