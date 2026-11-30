/**
 * Unit test suite for StoreClientsApiService.
 * Verifies store client queries, mutations, account statements, and offline cache fallbacks.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import {
  AccountStatement,
  ClientDetail,
  ClientSummary,
  CreateClientRequest,
  UserProfile,
} from '../models/domain.models';
import { OfflineConnectivityService } from '../offline/offline-connectivity.service';
import { StoreClientsApiService } from './store-clients-api.service';

describe('StoreClientsApiService', () => {
  let service: StoreClientsApiService;
  let httpMock: HttpTestingController;
  let connectivity: OfflineConnectivityService;
  let refreshSpy: jasmine.Spy;
  let userSignal = signal<UserProfile | null>(null);

  const sampleClients: ClientSummary[] = [
    {
      id: 'cli-1',
      clientCode: 'CLI-001',
      documentType: 'DNI',
      documentNumber: '72819043',
      firstName: 'María',
      lastName: 'Mendoza',
      fullName: 'María Mendoza',
      phone: '987654321',
      address: 'Av. Los Fresnos 452',
      username: 'maria.mendoza',
      status: 'ACTIVO',
      healthStatus: 'AL_DIA',
      currency: 'PEN',
      creditLimit: 500,
      currentDebt: 100,
      availableCredit: 400,
      overdueDays: 0,
      cutoffDay: 25,
      paymentDay: 5,
      maxInstallments: 6,
      compAnnualEffectiveRateDecimal: 0.185,
    },
    {
      id: 'cli-2',
      clientCode: 'CLI-002',
      documentType: 'DNI',
      documentNumber: '44556677',
      firstName: 'Luis',
      lastName: 'Quispe',
      fullName: 'Luis Quispe',
      phone: '911222333',
      address: null,
      username: 'luis.quispe',
      status: 'BLOQUEADO',
      healthStatus: 'BLOQUEADO',
      currency: 'PEN',
      creditLimit: 300,
      currentDebt: 300,
      availableCredit: 0,
      overdueDays: 35,
      cutoffDay: 25,
      paymentDay: 5,
      maxInstallments: 3,
      compAnnualEffectiveRateDecimal: 0.185,
    },
  ];

  const sampleDetail: ClientDetail = {
    ...sampleClients[0],
    storeId: 'store-3',
    storeName: 'Bodega Don Jose',
    creditCondition: {
      currency: 'PEN',
      creditLimit: 500,
      maxInstallments: 6,
      cutoffDay: 25,
      cutoffTime: '23:59:00',
      paymentDay: 5,
      compRateType: 'EFECTIVA',
      compRatePeriod: 'ANUAL',
      compRateDecimal: 0.185,
      compCapDays: null,
      moraRateType: 'EFECTIVA',
      moraRatePeriod: 'ANUAL',
      moraRateDecimal: 0.035,
      moraCapDays: null,
      acceptsLaw27291: true,
    },
  };

  beforeEach(() => {
    localStorage.clear();
    userSignal = signal<UserProfile | null>({
      id: 'u-store',
      role: 'ADMIN_NEGOCIO',
      storeId: 'store-3',
      storeName: 'Bodega Don Jose',
      clientId: null,
      clientCode: null,
      email: 'tienda@credi.pe',
      fullName: 'Don Jose',
    });

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { user: userSignal.asReadonly() } },
      ],
    });

    service = TestBed.inject(StoreClientsApiService);
    httpMock = TestBed.inject(HttpTestingController);
    connectivity = TestBed.inject(OfflineConnectivityService);
    refreshSpy = spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  describe('GoodPathTests', () => {
    it('should list, fetch detail, create, update, toggle status, and load account statement', () => {
      // Arrange
      const createPayload: CreateClientRequest = {
        documentType: 'DNI',
        documentNumber: '72819043',
        firstName: 'Maria',
        lastName: 'Mendoza',
        phone: '987654321',
        address: 'Lima',
        username: 'maria.mendoza',
        creditCondition: sampleDetail.creditCondition,
      };
      let createdPwd = '';
      let statementRes: AccountStatement | undefined;

      // Act
      service.listClients({ q: 'maria', status: 'ACTIVO' }).subscribe();
      const listReq = httpMock.expectOne(
        (req) =>
          req.url === `${environment.apiUrl}/store/clients` &&
          req.params.get('q') === 'maria' &&
          req.params.get('status') === 'ACTIVO',
      );
      listReq.flush([sampleClients[0]]);

      service.getClient('cli-1').subscribe();
      httpMock.expectOne(`${environment.apiUrl}/store/clients/cli-1`).flush(sampleDetail);

      service.createClient(createPayload).subscribe((res) => {
        createdPwd = res.temporaryPassword;
      });
      const postReq = httpMock.expectOne(`${environment.apiUrl}/store/clients`);
      expect(postReq.request.method).toBe('POST');
      postReq.flush({ client: sampleDetail, temporaryPassword: 'Cli#999' });

      service
        .updateClient('cli-1', {
          firstName: 'Maria',
          lastName: 'Mendoza',
          phone: '987654321',
          address: 'Lima',
          creditCondition: sampleDetail.creditCondition,
        })
        .subscribe();
      const putReq = httpMock.expectOne(`${environment.apiUrl}/store/clients/cli-1`);
      expect(putReq.request.method).toBe('PUT');
      putReq.flush(sampleDetail);

      service.updateClientStatus('cli-1', 'BLOQUEADO').subscribe();
      const patchReq = httpMock.expectOne(`${environment.apiUrl}/store/clients/cli-1/status`);
      expect(patchReq.request.body).toEqual({ status: 'BLOQUEADO' });
      patchReq.flush({ ...sampleDetail, status: 'BLOQUEADO' });

      service.getAccountStatement('cli-1').subscribe((res) => {
        statementRes = res;
      });
      const stmtReq = httpMock.expectOne(
        (req) =>
          req.url === `${environment.apiUrl}/store/clients/cli-1/statement` &&
          req.params.get('page') === '0' &&
          req.params.get('size') === '20',
      );
      stmtReq.flush({ client: sampleClients[0], storeName: 'Bodega Don Jose' } as AccountStatement);

      service.getAccountStatement('cli-1', 2, 10).subscribe();
      const pagedStmtReq = httpMock.expectOne(
        (req) =>
          req.url === `${environment.apiUrl}/store/clients/cli-1/statement` &&
          req.params.get('page') === '2' &&
          req.params.get('size') === '10',
      );
      pagedStmtReq.flush({ client: sampleClients[0], storeName: 'Bodega Don Jose' } as AccountStatement);

      // Assert
      expect(createdPwd).toBe('Cli#999');
      expect(statementRes?.storeName).toBe('Bodega Don Jose');
    });
  });

  describe('BadPathTests', () => {
    it('should fallback to locally filtered master client cache on HTTP status 0', () => {
      // Arrange
      service.listClients().subscribe();
      httpMock.expectOne(`${environment.apiUrl}/store/clients`).flush(sampleClients);

      let filteredClients: ClientSummary[] = [];

      // Act
      service.listClients({ q: 'maria', status: 'ACTIVO' }).subscribe((res) => {
        filteredClients = res;
      });
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/store/clients`)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Offline' });

      // Assert
      expect(connectivity.isOnline()).toBeFalse();
      expect(filteredClients.length).toBe(1);
      expect(filteredClients[0].clientCode).toBe('CLI-001');
    });

    it('should fallback cached client detail and statement on status 0 and propagate 422 errors', () => {
      // Arrange
      service.getClient('cli-1').subscribe();
      httpMock.expectOne(`${environment.apiUrl}/store/clients/cli-1`).flush(sampleDetail);
      service.getAccountStatement('cli-1').subscribe();
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/store/clients/cli-1/statement`)
        .flush({ client: sampleClients[0], storeName: 'Bodega Don Jose' } as AccountStatement);

      let cachedDetail: ClientDetail | undefined;
      let cachedStatement: AccountStatement | undefined;
      let validationStatus = 0;

      // Act
      service.getClient('cli-1').subscribe((res) => {
        cachedDetail = res;
      });
      httpMock
        .expectOne(`${environment.apiUrl}/store/clients/cli-1`)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Offline' });

      service.getAccountStatement('cli-1').subscribe((res) => {
        cachedStatement = res;
      });
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/store/clients/cli-1/statement`)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Offline' });

      service
        .updateClientStatus('cli-1', 'ACTIVO')
        .subscribe({
          error: (err) => {
            validationStatus = err.status;
          },
        });
      httpMock
        .expectOne(`${environment.apiUrl}/store/clients/cli-1/status`)
        .flush({ message: 'No permitido' }, { status: 422, statusText: 'Unprocessable' });

      // Assert
      expect(cachedDetail?.id).toBe('cli-1');
      expect(cachedStatement?.storeName).toBe('Bodega Don Jose');
      expect(validationStatus).toBe(422);
    });
  });

  describe('NeutralPathTests', () => {
    it('should serve cached listClients offline without HTTP request and fallback cacheScope to anon', () => {
      // Arrange
      service.listClients().subscribe();
      httpMock.expectOne(`${environment.apiUrl}/store/clients`).flush(sampleClients);
      refreshSpy.and.returnValue(false);
      let offlineList: ClientSummary[] = [];

      // Act
      service.listClients({ status: 'BLOQUEADO' }).subscribe((res) => {
        offlineList = res;
      });

      userSignal.set(null);
      refreshSpy.and.returnValue(true);
      service.listClients().subscribe();
      httpMock.expectOne(`${environment.apiUrl}/store/clients`).flush([]);

      // Assert
      expect(offlineList.length).toBe(1);
      expect(offlineList[0].id).toBe('cli-2');
      expect(localStorage.getItem('credi_offline_cache_v1:anon:clients__')).toBeTruthy();
    });
  });
});
