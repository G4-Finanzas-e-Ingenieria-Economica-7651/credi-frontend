/**
 * Production environment configuration.
 * Nginx reverse-proxies /api requests to the backend container or Azure App Service.
 */
export const environment = {
  production: true,
  apiUrl: '/api',
};
