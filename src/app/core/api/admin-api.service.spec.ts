/**
 * Unit test suite for AdminApiService.
 * Verifies store, user, rate-cap, and audit endpoints plus offline read-through caching for BCRP rate caps.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import {
  ActiveRateCapSummary,
  AdminUserSummary,
  AuditLogEntry,
  RateCap,
  StoreListResponse,
  UserProfile,
} from '../models/domain.models';
import { OfflineConnectivityService } from '../offline/offline-connectivity.service';
import { AdminApiService } from './admin-api.service';

describe('AdminApiService', () => {
  let service: AdminApiService;
  let httpMock: HttpTestingController;
  let connectivity: OfflineConnectivityService;
  let userSignal = signal<UserProfile | null>(null);

  const adminUser: UserProfile = {
    id: 'admin-1',
    role: 'ADMIN_SISTEMA',
    storeId: null,
    storeName: null,
    clientId: null,
    clientCode: null,
    email: 'admin@credi.pe',
    fullName: 'Super Admin',
  };

  beforeEach(() => {
    localStorage.clear();
    userSignal = signal<UserProfile | null>(adminUser);

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { user: userSignal.asReadonly() } },
      ],
    });

    service = TestBed.inject(AdminApiService);
    httpMock = TestBed.inject(HttpTestingController);
    connectivity = TestBed.inject(OfflineConnectivityService);
    spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  describe('GoodPathTests', () => {
    it('should list, create, and update status of stores with expected HTTP params and payloads', () => {
      // Arrange
      const listResp: StoreListResponse = { items: [], activeCount: 2, inactiveCount: 1 };
      let listResult: StoreListResponse | undefined;
      let tempPwd = '';
      let updatedStatus = '';

      // Act
      service.listStores('ACTIVA', '  Bodega  ').subscribe((res) => {
        listResult = res;
      });
      const listReq = httpMock.expectOne(
        (req) =>
          req.url === `${environment.apiUrl}/admin/stores` &&
          req.params.get('status') === 'ACTIVA' &&
          req.params.get('q') === 'Bodega',
      );
      expect(listReq.request.method).toBe('GET');
      listReq.flush(listResp);

      service
        .createStore({
          ruc: '20123456789',
          businessName: 'Bodega SAC',
          commercialName: 'Don Jose',
          businessLine: 'Bodega',
          address: 'Lima',
          phone: '987654321',
          adminEmail: 'jose@credi.pe',
        })
        .subscribe((res) => {
          tempPwd = res.temporaryPassword;
        });
      const createReq = httpMock.expectOne(`${environment.apiUrl}/admin/stores`);
      expect(createReq.request.method).toBe('POST');
      createReq.flush({ temporaryPassword: 'Temp#123' });

      service.updateStoreStatus('store-1', 'INACTIVA').subscribe((res) => {
        updatedStatus = res.status;
      });
      const patchReq = httpMock.expectOne(`${environment.apiUrl}/admin/stores/store-1/status`);
      expect(patchReq.request.method).toBe('PATCH');
      expect(patchReq.request.body).toEqual({ status: 'INACTIVA' });
      patchReq.flush({ id: 'store-1', status: 'INACTIVA' });

      // Assert
      expect(listResult).toEqual(listResp);
      expect(tempPwd).toBe('Temp#123');
      expect(updatedStatus).toBe('INACTIVA');
    });

    it('should manage platform users, rate caps, and audit log queries', () => {
      // Arrange
      const rateCaps: RateCap[] = [
        {
          id: 'rc-1',
          currency: 'PEN',
          rateKind: 'COMPENSATORIA',
          maxRateDecimal: 1.1468,
          validFrom: '2026-01-01',
          validTo: null,
          source: 'Circular BCRP',
        },
      ];
      const activeSummary: ActiveRateCapSummary = {
        currency: 'PEN',
        compensatoriaMaxTea: 1.1468,
        moratoriaMaxTea: 0.172,
        vigenteDesde: '2026-01-01',
        fuente: 'BCRP',
      };
      let usersRes: AdminUserSummary[] = [];
      let resetRes = '';
      let auditRes: AuditLogEntry[] = [];
      let activeRes: ActiveRateCapSummary | undefined;

      // Act
      service.listUsers({ role: 'ADMIN_NEGOCIO', status: 'ACTIVO', q: 'jose' }).subscribe((res) => {
        usersRes = res;
      });
      const usersReq = httpMock.expectOne(
        (req) =>
          req.url === `${environment.apiUrl}/admin/users` &&
          req.params.get('role') === 'ADMIN_NEGOCIO' &&
          req.params.get('status') === 'ACTIVO' &&
          req.params.get('q') === 'jose',
      );
      usersReq.flush([]);

      service.updateUserStatus('u-1', 'BLOQUEADO').subscribe();
      const statusReq = httpMock.expectOne(`${environment.apiUrl}/admin/users/u-1/status`);
      expect(statusReq.request.method).toBe('PATCH');
      statusReq.flush({ id: 'u-1', status: 'BLOQUEADO' });

      service.resetUserPassword('u-1').subscribe((res) => {
        resetRes = res.temporaryPassword;
      });
      const resetReq = httpMock.expectOne(`${environment.apiUrl}/admin/users/u-1/reset-password`);
      expect(resetReq.request.method).toBe('POST');
      resetReq.flush({ temporaryPassword: 'NewTemp#99' });

      service.listRateCaps().subscribe();
      httpMock.expectOne(`${environment.apiUrl}/admin/rate-caps`).flush(rateCaps);

      service.getActiveRateCaps('PEN').subscribe((res) => {
        activeRes = res;
      });
      const activeReq = httpMock.expectOne(
        (req) => req.url === `${environment.apiUrl}/rate-caps/active` && req.params.get('currency') === 'PEN',
      );
      activeReq.flush(activeSummary);

      service
        .createRateCap({
          currency: 'PEN',
          rateKind: 'COMPENSATORIA',
          maxRateDecimal: 1.1,
          validFrom: '2026-11-01',
          validTo: null,
          source: 'BCRP',
        })
        .subscribe();
      const createRcReq = httpMock.expectOne(`${environment.apiUrl}/admin/rate-caps`);
      expect(createRcReq.request.method).toBe('POST');
      createRcReq.flush(rateCaps[0]);

      service.listAuditLogs({ action: 'LOGIN', entity: 'USUARIO', from: '2026-11-01', limit: 25 }).subscribe((res) => {
        auditRes = res;
      });
      const auditReq = httpMock.expectOne(
        (req) =>
          req.url === `${environment.apiUrl}/admin/audit` &&
          req.params.get('action') === 'LOGIN' &&
          req.params.get('entity') === 'USUARIO' &&
          req.params.get('from') === '2026-11-01' &&
          req.params.get('limit') === '25',
      );
      auditReq.flush([]);

      // Assert
      expect(usersRes).toEqual([]);
      expect(resetRes).toBe('NewTemp#99');
      expect(activeRes).toEqual(activeSummary);
      expect(auditRes).toEqual([]);
    });

    it('should pass page and size query params and parse X-Total-Count and X-Total-Pages headers', () => {
      // Arrange
      let itemsResult: AdminUserSummary[] = [];
      let pageMeta = { total: 0, pages: 0 };

      // Act
      service.listUsers({ page: 1, size: 30 }).subscribe((res) => {
        itemsResult = res;
        const meta = service.lastUsersPagination();
        pageMeta = { total: meta.total, pages: meta.pages };
      });
      const req = httpMock.expectOne(
        (r) =>
          r.url === `${environment.apiUrl}/admin/users` &&
          r.params.get('page') === '1' &&
          r.params.get('size') === '30',
      );
      req.flush(
        [{ id: 'u-31', email: 'u31@credi.pe' }],
        {
          headers: {
            'X-Total-Count': '45',
            'X-Total-Pages': '2',
            'X-Page': '1',
            'X-Page-Size': '30',
          },
        },
      );

      // Assert
      expect(itemsResult.length).toBe(1);
      expect(pageMeta).toEqual({ total: 45, pages: 2 });
    });
  });

  describe('BadPathTests', () => {
    it('should fallback to cached rate caps on HTTP status 0 and propagate non-zero HTTP errors', () => {
      // Arrange
      const cachedCaps: ActiveRateCapSummary = {
        currency: 'USD',
        compensatoriaMaxTea: 0.9,
        moratoriaMaxTea: 0.135,
        vigenteDesde: '2026-07-01',
        fuente: 'BCRP',
      };
      service.getActiveRateCaps('USD').subscribe();
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/rate-caps/active`)
        .flush(cachedCaps);

      let fallbackResult: ActiveRateCapSummary | undefined;
      let createErrorStatus = 0;

      // Act
      service.getActiveRateCaps('USD').subscribe((res) => {
        fallbackResult = res;
      });
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/rate-caps/active`)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Offline' });

      service
        .createStore({
          ruc: '20123456789',
          businessName: 'Dup',
          commercialName: 'Dup',
          businessLine: 'Bodega',
          address: 'Lima',
          phone: '987654321',
          adminEmail: 'dup@credi.pe',
        })
        .subscribe({
          error: (err) => {
            createErrorStatus = err.status;
          },
        });
      httpMock
        .expectOne(`${environment.apiUrl}/admin/stores`)
        .flush({ message: 'RUC duplicado' }, { status: 409, statusText: 'Conflict' });

      // Assert
      expect(fallbackResult).toEqual(cachedCaps);
      expect(connectivity.isOnline()).toBeFalse();
      expect(createErrorStatus).toBe(409);
    });
  });

  describe('NeutralPathTests', () => {
    it('should omit optional query params when absent and use global cache scope when unauthenticated', () => {
      // Arrange
      userSignal.set(null);

      // Act
      service.listStores().subscribe();
      const storesReq = httpMock.expectOne(`${environment.apiUrl}/admin/stores`);

      service.listUsers().subscribe();
      const usersReq = httpMock.expectOne(`${environment.apiUrl}/admin/users`);

      service.listAuditLogs().subscribe();
      const auditReq = httpMock.expectOne(
        (req) => req.url === `${environment.apiUrl}/admin/audit` && req.params.get('limit') === '100',
      );

      service.listRateCaps().subscribe();
      const rcReq = httpMock.expectOne(`${environment.apiUrl}/admin/rate-caps`);

      // Assert
      expect(storesReq.request.params.keys()).toEqual([]);
      expect(usersReq.request.params.keys()).toEqual([]);
      expect(auditReq.request.params.keys()).toEqual(['limit']);
      storesReq.flush({ items: [], activeCount: 0, inactiveCount: 0 });
      usersReq.flush([]);
      auditReq.flush([]);
      rcReq.flush([]);
      expect(localStorage.getItem('credi_offline_cache_v1:global:rate-caps-all')).toBeTruthy();
    });
  });
});
