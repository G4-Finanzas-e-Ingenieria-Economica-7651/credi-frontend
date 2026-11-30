# Credi Frontend (Angular 20 PWA + Offline-First)

Aplicacion web progresiva (mobile-first y offline-first) para gestion de credito vecinal, punto de venta, simulador frances, estados de cuenta y portal del cliente.

## Tecnologías
- Angular 20 (Standalone Components + Signals), TypeScript, Tailwind CSS 3
- PWA offline-first: Service Worker, Web App Manifest y cola de sincronización offline
- jsPDF + jspdf-autotable (exportación PDF)
- Karma + Jasmine y ESLint

## Comandos y pruebas locales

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

## Despliegue en la nube (Render)
- Frontend (Static Site): https://credi-frontend-frhm.onrender.com
- Backend (Web Service Docker): https://credi-backend-5fir.onrender.com
  - Healthcheck: https://credi-backend-5fir.onrender.com/api/health
  - Topes BCRP vigentes: https://credi-backend-5fir.onrender.com/api/rate-caps/active?currency=PEN
  - Swagger UI: https://credi-backend-5fir.onrender.com/swagger/index.html
- Base de datos: PostgreSQL 16 gestionado en Render (`credi-postgres`, Oregon, Flyway V1 a V5); proyecto respaldo en Supabase us-east-1.

## Credenciales demo
| Perfil | Usuario | Clave |
|---|---|---|
| Tienda (Bodega Don José) | admin@donjose.pe | TiendaDonJose2026! |
| Cliente (con corte vencido) | maria.mendoza | ClienteMaria2026! |
| Cliente (al día) | carlos.ramos | ClienteCarlos2026! |
| Admin del sistema | admin@credi.pe | AdminCredi2026! |

## Static Site de Render (`render.yaml`)

Este repositorio incluye `render.yaml` listo para desplegar en Render como Static Site:
- Compila Angular en `dist/credi-frontend/browser`
- Proxea `/api/*` hacia `https://credi-backend-5fir.onrender.com/api/*`
- Configura fallback SPA (`/*` -> `/index.html`), CSP estricta y politicas de cache PWA para `/sw.js` e `/index.html`
