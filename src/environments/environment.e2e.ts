// Solo para las pruebas e2e: el BFF lo simula Playwright y la sesión la da msal-config.e2e.ts
export const environment = {
  production: true,
  entraId: {
    clientId: '00000000-0000-0000-0000-000000000000',
    tenantId: '00000000-0000-0000-0000-000000000000',
    authority: 'https://login.microsoftonline.com/00000000-0000-0000-0000-000000000000/',
    redirectUri: 'https://localhost:4300',
    postLogoutRedirectUri: 'https://localhost:4300',
    apiScopeName: 'access_as_user',
  },
  bffBaseUrl: 'https://bff.e2e.test',
  supportEmail: 'soporte@barriodigital.example',
  session: {
    staffIdleMinutes: 15,
    staffIdleWarnMinutes: 2,
  },
};
