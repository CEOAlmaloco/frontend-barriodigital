export const environment = {
  production: true,
  entraId: {
    clientId: 'a0773f3e-abc6-4b53-86fc-9d33a2eddef3',
    tenantId: 'ce6e98c4-63f0-4b79-83e5-20925b5fada2',
    authority: 'https://login.microsoftonline.com/ce6e98c4-63f0-4b79-83e5-20925b5fada2/',
    redirectUri: 'https://main.d3thd1ujxbnr3u.amplifyapp.com',
    postLogoutRedirectUri: 'https://main.d3thd1ujxbnr3u.amplifyapp.com',
    apiScopeName: 'access_as_user'
  },
  // URL de la Api Gateway
  bffBaseUrl: 'https://6wakcrp1ya.execute-api.us-east-1.amazonaws.com',
  supportEmail: 'soporte@barriodigital.example',
  session: {
    /** Minutos sin actividad antes de cerrar sesión del personal. */
    staffIdleMinutes: 15,
    /** Minutos de aviso previos al cierre. */
    staffIdleWarnMinutes: 2,
  },
};
