import { Routes } from '@angular/router';
import { guestOnlyGuard, roleGuard } from './core/auth/role.guard';

/**
 * Role-isolated lazy-loaded route configuration for all Credi screens.
 */
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    path: 'login',
    title: 'Iniciar sesion - Credi',
    canActivate: [guestOnlyGuard],
    loadComponent: () =>
      import('./features/auth/login-page.component').then((m) => m.LoginPageComponent),
  },
  {
    path: 'afiliar-tienda',
    title: 'Afiliar mi tienda - Credi',
    canActivate: [guestOnlyGuard],
    loadComponent: () =>
      import('./features/auth/store-affiliation-page.component').then(
        (m) => m.StoreAffiliationPageComponent,
      ),
  },
  {
    path: 'cambiar-clave',
    title: 'Cambiar clave obligatoria - Credi',
    canActivate: [roleGuard(['ADMIN_SISTEMA', 'ADMIN_NEGOCIO', 'CLIENTE'])],
    loadComponent: () =>
      import('./features/auth/force-password-change-page.component').then(
        (m) => m.ForcePasswordChangePageComponent,
      ),
  },
  {
    path: 'admin',
    canActivate: [roleGuard(['ADMIN_SISTEMA'])],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'stores' },
      {
        path: 'stores',
        title: 'Bodegas - Credi',
        loadComponent: () =>
          import('./features/admin/stores-page.component').then((m) => m.AdminStoresPageComponent),
      },
      {
        path: 'users',
        title: 'Usuarios - Credi',
        loadComponent: () =>
          import('./features/admin/users-page.component').then((m) => m.AdminUsersPageComponent),
      },
      {
        path: 'rate-caps',
        title: 'Topes de tasa - Credi',
        loadComponent: () =>
          import('./features/admin/rate-caps-page.component').then(
            (m) => m.AdminRateCapsPageComponent,
          ),
      },
      {
        path: 'audit',
        title: 'Auditoria - Credi',
        loadComponent: () =>
          import('./features/admin/audit-page.component').then((m) => m.AdminAuditPageComponent),
      },
    ],
  },
  {
    path: 'store',
    canActivate: [roleGuard(['ADMIN_NEGOCIO'])],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'clients' },
      {
        path: 'clients',
        title: 'Clientes - Credi',
        loadComponent: () =>
          import('./features/store/clients/clients-list-page.component').then(
            (m) => m.ClientsListPageComponent,
          ),
      },
      {
        path: 'clients/new',
        title: 'Nuevo cliente - Credi',
        loadComponent: () =>
          import('./features/store/clients/client-form-page.component').then(
            (m) => m.ClientFormPageComponent,
          ),
      },
      {
        path: 'clients/:id/edit',
        title: 'Editar cliente - Credi',
        loadComponent: () =>
          import('./features/store/clients/client-form-page.component').then(
            (m) => m.ClientFormPageComponent,
          ),
      },
      {
        path: 'catalog',
        title: 'Catalogo - Credi',
        loadComponent: () =>
          import('./features/store/catalog/catalog-page.component').then(
            (m) => m.CatalogPageComponent,
          ),
      },
      {
        path: 'pos',
        title: 'Punto de venta fiado - Credi',
        loadComponent: () =>
          import('./features/store/pos/pos-page.component').then((m) => m.PosPageComponent),
      },
      {
        path: 'simulator',
        title: 'Simulador de cuotas - Credi',
        loadComponent: () =>
          import('./features/store/simulator/simulator-page.component').then(
            (m) => m.SimulatorPageComponent,
          ),
      },
      {
        path: 'cutoffs',
        title: 'Cortes de pago - Credi',
        loadComponent: () =>
          import('./features/store/cutoffs/cutoffs-page.component').then(
            (m) => m.CutoffsPageComponent,
          ),
      },
      {
        path: 'accounts',
        title: 'Estado de cuenta - Credi',
        loadComponent: () =>
          import('./features/store/accounts/account-statement-page.component').then(
            (m) => m.AccountStatementPageComponent,
          ),
      },
      {
        path: 'accounts/:clientId',
        title: 'Detalle de cuenta - Credi',
        loadComponent: () =>
          import('./features/store/accounts/account-statement-page.component').then(
            (m) => m.AccountStatementPageComponent,
          ),
      },
      {
        path: 'collections',
        title: 'Cobranza - Credi',
        loadComponent: () =>
          import('./features/store/collections/collections-page.component').then(
            (m) => m.CollectionsPageComponent,
          ),
      },
    ],
  },
  {
    path: 'client',
    canActivate: [roleGuard(['CLIENTE'])],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'account' },
      {
        path: 'account',
        title: 'Mi cuenta - Credi',
        loadComponent: () =>
          import('./features/client/client-account-page.component').then(
            (m) => m.ClientAccountPageComponent,
          ),
      },
      {
        path: 'purchases',
        title: 'Mis compras - Credi',
        loadComponent: () =>
          import('./features/client/client-purchases-page.component').then(
            (m) => m.ClientPurchasesPageComponent,
          ),
      },
      {
        path: 'payments',
        title: 'Mis pagos - Credi',
        loadComponent: () =>
          import('./features/client/client-payments-page.component').then(
            (m) => m.ClientPaymentsPageComponent,
          ),
      },
    ],
  },
  {
    path: 'demo',
    title: 'Guion de demo - Credi',
    loadComponent: () =>
      import('./features/demo/demo-console-page.component').then((m) => m.DemoConsolePageComponent),
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
