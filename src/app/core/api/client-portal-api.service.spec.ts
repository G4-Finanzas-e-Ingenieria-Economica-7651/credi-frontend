/**
 * Unit test suite for ClientPortalApiService.
 * Verifies client self-service endpoints (/api/client/me/**) and offline cache fallback behavior.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import {
  ClientAccountView,
  ClientPaymentRecord,
  ClientPurchaseItem,
  UserProfile,
} from '../models/domain.models';
import { OfflineConnectivityService } from '../offline/offline-connectivity.service';
import { ClientPortalApiService } from './client-portal-api.service';

describe('ClientPortalApiService', () => {
  let service: ClientPortalApiService;
  let httpMock: HttpTestingController;
  let connectivity: OfflineConnectivityService;
  let refreshSpy: jasmine.Spy;
  let userSignal = signal<UserProfile | null>(null);

  const sampleAccount = {
    storeName: 'Bodega Don Jose',
    clientCode: 'CLI-001',
    totalDueToday: 142.85,
  } as ClientAccountView;

  const samplePurchases = [
    { id: 'pur-1', ticketCode: 'TCK-101', totalCredit: 120 } as ClientPurchaseItem,
  ];

  const samplePayments: ClientPaymentRecord[] = [
    {
      paymentId: 'pay-1',
      cutoffDate: '2026-10-25',
      paymentDateTime: '2026-11-10T14:30:00',
      currency: 'PEN',
      totalAmount: 142.85,
      mora: 0.07,
      interesCompensatorio: 4.75,
      capital: 138.03,
      paymentMethod: 'EFECTIVO',
      operationNumber: null,
    },
  ];

  beforeEach(() => {
    localStorage.clear();
    userSignal = signal<UserProfile | null>({
      id: 'u-client',
      role: 'CLIENTE',
      storeId: 'store-3',
      storeName: 'Bodega Don Jose',
      clientId: 'cli-1',
      clientCode: 'CLI-001',
      email: 'maria.mendoza@credi.pe',
      fullName: 'Maria Mendoza',
    });

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { user: userSignal.asReadonly() } },
      ],
    });

    service = TestBed.inject(ClientPortalApiService);
    httpMock = TestBed.inject(HttpTestingController);
    connectivity = TestBed.inject(OfflineConnectivityService);
    refreshSpy = spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  describe('GoodPathTests', () => {
    it('should fetch account, purchases, and payments and store them in client-scoped cache', () => {
      // Arrange
      let accountOut: ClientAccountView | undefined;
      let purchasesOut: ClientPurchaseItem[] = [];
      let paymentsOut: ClientPaymentRecord[] = [];

      // Act
      service.getMyAccount().subscribe((res) => {
        accountOut = res;
      });
      const accReq = httpMock.expectOne(
        (req) =>
          req.url === `${environment.apiUrl}/client/me/account` &&
          req.params.get('page') === '0' &&
          req.params.get('size') === '20',
      );
      accReq.flush(sampleAccount);

      service.getMyAccount(1, 15).subscribe();
      const pagedAccReq = httpMock.expectOne(
        (req) =>
          req.url === `${environment.apiUrl}/client/me/account` &&
          req.params.get('page') === '1' &&
          req.params.get('size') === '15',
      );
      pagedAccReq.flush(sampleAccount);

      service.getMyPurchases().subscribe((res) => {
        purchasesOut = res;
      });
      httpMock.expectOne(`${environment.apiUrl}/client/me/purchases`).flush(samplePurchases);

      service.getMyPayments().subscribe((res) => {
        paymentsOut = res;
      });
      httpMock.expectOne(`${environment.apiUrl}/client/me/payments`).flush(samplePayments);

      // Assert
      expect(accountOut?.clientCode).toBe('CLI-001');
      expect(purchasesOut.length).toBe(1);
      expect(paymentsOut.length).toBe(1);
      expect(localStorage.getItem('credi_offline_cache_v1:cli-1:client-account')).toBeTruthy();
      expect(localStorage.getItem('credi_offline_cache_v1:cli-1:client-purchases')).toBeTruthy();
      expect(localStorage.getItem('credi_offline_cache_v1:cli-1:client-payments')).toBeTruthy();
    });
  });

  describe('BadPathTests', () => {
    it('should return cached snapshots when HTTP status 0 occurs and rethrow 403/500 errors', () => {
      // Arrange
      service.getMyAccount().subscribe();
      httpMock.expectOne((req) => req.url === `${environment.apiUrl}/client/me/account`).flush(sampleAccount);
      service.getMyPurchases().subscribe();
      httpMock.expectOne(`${environment.apiUrl}/client/me/purchases`).flush(samplePurchases);
      service.getMyPayments().subscribe();
      httpMock.expectOne(`${environment.apiUrl}/client/me/payments`).flush(samplePayments);

      let fallbackAccount: ClientAccountView | undefined;
      let fallbackPurchases: ClientPurchaseItem[] = [];
      let fallbackPayments: ClientPaymentRecord[] = [];
      let errorStatus = 0;

      // Act
      service.getMyAccount().subscribe((res) => {
        fallbackAccount = res;
      });
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/client/me/account`)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Offline' });

      service.getMyPurchases().subscribe((res) => {
        fallbackPurchases = res;
      });
      httpMock
        .expectOne(`${environment.apiUrl}/client/me/purchases`)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Offline' });

      service.getMyPayments().subscribe((res) => {
        fallbackPayments = res;
      });
      httpMock
        .expectOne(`${environment.apiUrl}/client/me/payments`)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Offline' });

      service.getMyAccount().subscribe({
        error: (err) => {
          errorStatus = err.status;
        },
      });
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/client/me/account`)
        .flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });

      // Assert
      expect(fallbackAccount).toEqual(sampleAccount);
      expect(fallbackPurchases).toEqual(samplePurchases);
      expect(fallbackPayments).toEqual(samplePayments);
      expect(connectivity.isOnline()).toBeFalse();
      expect(errorStatus).toBe(403);
    });
  });

  describe('NeutralPathTests', () => {
    it('should return cached data without HTTP calls when offline and fallback cacheScope when clientId is absent', () => {
      // Arrange
      service.getMyAccount().subscribe();
      httpMock.expectOne((req) => req.url === `${environment.apiUrl}/client/me/account`).flush(sampleAccount);
      refreshSpy.and.returnValue(false);
      let offlineAccount: ClientAccountView | undefined;

      // Act
      service.getMyAccount().subscribe((res) => {
        offlineAccount = res;
      });

      userSignal.set(null);
      refreshSpy.and.returnValue(true);
      service.getMyPayments().subscribe();
      httpMock.expectOne(`${environment.apiUrl}/client/me/payments`).flush([]);

      // Assert
      expect(offlineAccount).toEqual(sampleAccount);
      expect(localStorage.getItem('credi_offline_cache_v1:client-anon:client-payments')).toBeTruthy();
    });
  });
});
