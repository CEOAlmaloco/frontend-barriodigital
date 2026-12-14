import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import {
  MSAL_GUARD_CONFIG,
  MSAL_INSTANCE,
  MsalBroadcastService,
  MsalGuard,
  MsalGuardConfiguration,
  MsalInterceptorConfiguration,
  MsalService,
} from '@azure/msal-angular';
import {
  AccountInfo,
  AuthenticationResult,
  BrowserCacheLocation,
  EventCallbackFunction,
  EventType,
  IPublicClientApplication,
  InteractionRequiredAuthError,
  InteractionType,
  PublicClientApplication,
  RedirectRequest,
} from '@azure/msal-browser';

import { environment } from '../../../environments/environment';

/**
 * Reemplazo de msal-config.ts SOLO para la configuración e2e de angular.json (fileReplacements): una instancia
 * de MSAL sin Entra ID para que las pruebas de accesibilidad y rendimiento corran en la integración continua.
 * La prueba elige el rol con sessionStorage[E2E_ROLE_KEY]; sin él no hay sesión. El token no lleva firma: el
 * BFF lo rechazaría, y en las pruebas el BFF está simulado. Nunca entra en el build de producción, y la CI lo
 * verifica buscando E2E_AUTH_MARKER en dist.
 */
export const E2E_AUTH_MARKER = 'bd-e2e-fake-auth';
const E2E_ROLE_KEY = 'bd.e2e.role';

export const apiScope = `api://${environment.entraId.clientId}/${environment.entraId.apiScopeName}`;

export const loginRequest: RedirectRequest = { scopes: ['openid', 'profile', apiScope] };

export function MSALInterceptorConfigFactory(): MsalInterceptorConfiguration {
  return {
    interactionType: InteractionType.Redirect,
    protectedResourceMap: new Map([[`${environment.bffBaseUrl}/*`, [apiScope]]]),
    strictMatching: true,
  };
}

export function removeLogoutStateFromUrl(): void {}

function base64Url(value: object): string {
  return btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

/**
 * Hereda de PublicClientApplication para que el bundle cargue el mismo código de MSAL que producción y la
 * medición de rendimiento sea comparable; solo reemplaza lo que hablaría con Entra ID.
 */
class E2eClientApplication extends PublicClientApplication {
  private readonly callbacks = new Map<string, EventCallbackFunction>();
  private readonly role = sessionStorage.getItem(E2E_ROLE_KEY);
  private active: AccountInfo | null = this.role
    ? {
        homeAccountId: `${E2E_AUTH_MARKER}.${this.role}`,
        localAccountId: `e2e-${this.role.toLowerCase()}`,
        environment: 'e2e',
        tenantId: 'e2e',
        username: `${this.role.toLowerCase()}@barriodigital.example`,
        name: `Usuario de prueba (${this.role})`,
      }
    : null;

  constructor() {
    super({
      auth: { clientId: environment.entraId.clientId, authority: environment.entraId.authority },
      cache: { cacheLocation: BrowserCacheLocation.SessionStorage },
    });
  }

  override initialize(): Promise<void> {
    return Promise.resolve();
  }

  override addEventCallback(callback: EventCallbackFunction): string {
    const id = String(this.callbacks.size);
    this.callbacks.set(id, callback);
    return id;
  }

  override removeEventCallback(id: string): void {
    this.callbacks.delete(id);
  }

  override async handleRedirectPromise(): Promise<AuthenticationResult | null> {
    this.emit(EventType.HANDLE_REDIRECT_START);
    this.emit(EventType.HANDLE_REDIRECT_END);
    return null;
  }

  override getAllAccounts(): AccountInfo[] {
    return this.active ? [this.active] : [];
  }

  override getActiveAccount(): AccountInfo | null {
    return this.active;
  }

  override setActiveAccount(account: AccountInfo | null): void {
    this.active = account;
  }

  override async acquireTokenSilent(): Promise<AuthenticationResult> {
    if (!this.active || !this.role) {
      throw new InteractionRequiredAuthError('no_account_in_silent_request', 'e2e');
    }
    const claims = { roles: [this.role], oid: this.active.localAccountId };
    return {
      authority: 'e2e',
      uniqueId: this.active.localAccountId,
      tenantId: 'e2e',
      scopes: [apiScope],
      account: this.active,
      idToken: '',
      idTokenClaims: {},
      accessToken: `${base64Url({ alg: 'none' })}.${base64Url(claims)}.e2e`,
      fromCache: true,
      expiresOn: new Date(Date.now() + 3_600_000),
      tokenType: 'Bearer',
      correlationId: 'e2e',
    };
  }

  override async loginRedirect(): Promise<void> {}

  override async logoutRedirect(): Promise<void> {
    sessionStorage.removeItem(E2E_ROLE_KEY);
    this.active = null;
  }

  override async clearCache(): Promise<void> {
    this.active = null;
  }

  private emit(eventType: EventType): void {
    const message = {
      eventType,
      interactionType: null,
      payload: null,
      error: null,
      timestamp: Date.now(),
      correlationId: 'e2e',
    };
    this.callbacks.forEach((callback) => callback(message));
  }
}

function createMsalGuardConfig(): MsalGuardConfiguration {
  return {
    interactionType: InteractionType.Redirect,
    authRequest: loginRequest,
    loginFailedRoute: '/',
  };
}

export function provideMsal(): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: MSAL_INSTANCE,
      useFactory: (): IPublicClientApplication => new E2eClientApplication(),
    },
    { provide: MSAL_GUARD_CONFIG, useFactory: createMsalGuardConfig },
    MsalService,
    MsalBroadcastService,
    MsalGuard,
  ]);
}
