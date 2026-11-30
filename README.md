# Credi Frontend (Angular 20 PWA + Offline-First)

Aplicacion web progresiva (mobile-first y offline-first) para gestion de credito vecinal, punto de venta, simulador frances, estados de cuenta y portal del cliente.

## Comandos locales

```powershell
npm ci
npm start
```

Pruebas, lint y compilacion de produccion:

```powershell
npx ng test --watch=false --browsers=ChromeHeadless --code-coverage
npm run lint
npm run build
```

## Despliegue en Render (Static Site)

Este repositorio incluye `render.yaml` listo para desplegar en Render como Static Site:
- Compila Angular en `dist/credi-frontend/browser`
- Proxea `/api/*` hacia `https://credi-backend.onrender.com/api/*` (ajustar el dominio si tu servicio backend usa otro nombre en Render)
- Configura fallback SPA (`/*` -> `/index.html`), CSP estricta y politicas de cache PWA para `/sw.js` e `/index.html`
