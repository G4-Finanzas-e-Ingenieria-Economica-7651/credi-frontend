/**
 * Unit test suite for StoreOperationsApiService.
 * Verifies simulation, POS purchases, cutoffs, collections, and offline read-through caching on status 0.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import {
  CollectionPendingSummary,
  CutoffDetail,
  CutoffOverview,
  InstallmentSimulationResponse,
  PaymentReceipt,
  PurchaseRecord,
  UserProfile,
} from '../models/domain.models';
import { OfflineConnectivityService } from '../offline/offline-connectivity.service';
import { StoreOperationsApiService } from './store-operations-api.service';

describe('StoreOperationsApiService', () => {
  let service: StoreOperationsApiService;
  let httpMock: HttpTestingController;
  let connectivity: OfflineConnectivityService;
  let userSignal = signal<UserProfile | null>(null);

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

    service = TestBed.inject(StoreOperationsApiService);
    httpMock = TestBed.inject(HttpTestingController);
    connectivity = TestBed.inject(OfflineConnectivityService);
    spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  describe('GoodPathTests', () => {
    it('should execute simulations, purchases, cutoffs, and payments endpoints cleanly', () => {
      // Arrange
      const simResponse = { constantInstallment: 41.46 } as InstallmentSimulationResponse;
      const purchaseResp = { id: 'pur-1', ticketCode: 'TCK-01' } as PurchaseRecord;
      const cutoffOverview = { totalReceivable: 142.78, clients: [] } as unknown as CutoffOverview;
      const receiptResp = { paymentId: 'pay-1' } as PaymentReceipt;

      let simOut: InstallmentSimulationResponse | undefined;
      let purOut: PurchaseRecord | undefined;
      let cutOut: CutoffOverview | undefined;
      let payOut: PaymentReceipt | undefined;

      // Act
      service
        .simulateInstallments({ clientId: 'cli-1', amount: 120, installments: 3 })
        .subscribe((res) => {
          simOut = res;
        });
      httpMock
        .expectOne(`${environment.apiUrl}/store/simulations/installments`)
        .flush(simResponse);

      service
        .createPurchase({
          clientId: 'cli-1',
          modality: 'PAGO_UNICO',
          installments: 1,
          items: [{ productId: 'prod-1', quantity: 1 }],
        })
        .subscribe((res) => {
          purOut = res;
        });
      httpMock.expectOne(`${environment.apiUrl}/store/purchases`).flush(purchaseResp);

      service.generateCutoffs('2026-10-25').subscribe((res) => {
        cutOut = res;
      });
      const genReq = httpMock.expectOne(`${environment.apiUrl}/store/cutoffs/generate`);
      expect(genReq.request.body).toEqual({ referenceDate: '2026-10-25' });
      genReq.flush(cutoffOverview);

      let objCycleOut: CutoffOverview | undefined;
      service.generateCutoffs({ cycleDate: '2026-11-25' }).subscribe((res) => {
        objCycleOut = res;
      });
      const objCycleReq = httpMock.expectOne(`${environment.apiUrl}/store/cutoffs/generate`);
      expect(objCycleReq.request.body).toEqual({ cycleDate: '2026-11-25' });
      objCycleReq.flush(cutoffOverview);

      let objBothOut: CutoffOverview | undefined;
      service
        .generateCutoffs({ cycleDate: '2026-11-25', referenceDate: '2026-11-28' })
        .subscribe((res) => {
          objBothOut = res;
        });
      const objBothReq = httpMock.expectOne(`${environment.apiUrl}/store/cutoffs/generate`);
      expect(objBothReq.request.body).toEqual({
        cycleDate: '2026-11-25',
        referenceDate: '2026-11-28',
      });
      objBothReq.flush(cutoffOverview);

      service
        .registerPayment({
          cutOffId: 'cut-1',
          amountReceived: 143.19,
          paymentMethod: 'YAPE_PLIN',
          operationNumber: 'OP-778',
          paymentDate: '2026-11-10',
        })
        .subscribe((res) => {
          payOut = res;
        });
      const payReq = httpMock.expectOne(`${environment.apiUrl}/store/payments`);
      expect(payReq.request.body).toEqual({
        cutOffId: 'cut-1',
        amountReceived: 143.19,
        paymentMethod: 'YAPE_PLIN',
        operationNumber: 'OP-778',
        paymentDate: '2026-11-10',
      });
      payReq.flush(receiptResp);

      let earlyOut: PaymentReceipt | undefined;
      service
        .registerEarlySettlement({
          targetType: 'COMPRA',
          targetId: 'comp-4',
          amountReceived: 241.44,
          paymentMethod: 'EFECTIVO',
          operationNumber: null,
          paymentDate: '2026-11-10',
        })
        .subscribe((res) => {
          earlyOut = res;
        });
      const earlyReq = httpMock.expectOne(`${environment.apiUrl}/store/payments/early-settle`);
      expect(earlyReq.request.body).toEqual({
        targetType: 'COMPRA',
        targetId: 'comp-4',
        amountReceived: 241.44,
        paymentMethod: 'EFECTIVO',
        operationNumber: null,
        paymentDate: '2026-11-10',
      });
      earlyReq.flush({ ...receiptResp, receiptCode: 'PAG-0044' });

      let datedPending: CollectionPendingSummary | undefined;
      service.getPendingCollection('cli-4', '2026-11-10').subscribe((res) => {
        datedPending = res;
      });
      const datedReq = httpMock.expectOne(
        (req) =>
          req.url === `${environment.apiUrl}/store/collections/client/cli-4` &&
          req.params.get('paymentDate') === '2026-11-10',
      );
      datedReq.flush({
        clientId: 'cli-4',
        evaluationDate: '2026-11-10',
        totalDueToday: 0,
      } as CollectionPendingSummary);

      // Assert
      expect(simOut?.constantInstallment).toBe(41.46);
      expect(purOut?.ticketCode).toBe('TCK-01');
      expect(cutOut?.totalReceivable).toBe(142.78);
      expect(objCycleOut?.totalReceivable).toBe(142.78);
      expect(objBothOut?.totalReceivable).toBe(142.78);
      expect(payOut?.paymentId).toBe('pay-1');
      expect(earlyOut?.receiptCode).toBe('PAG-0044');
      expect(datedPending?.evaluationDate).toBe('2026-11-10');
    });

    it('should support referenceDate-only object overload on generateCutoffs', () => {
      // Arrange
      const cutoffOverview = { totalReceivable: 99.5, clients: [] } as unknown as CutoffOverview;
      let result: CutoffOverview | undefined;

      // Act
      service.generateCutoffs({ referenceDate: '2026-11-30' }).subscribe((res) => {
        result = res;
      });
      const req = httpMock.expectOne(`${environment.apiUrl}/store/cutoffs/generate`);
      const sentBody = req.request.body;
      req.flush(cutoffOverview);

      // Assert
      expect(sentBody).toEqual({ referenceDate: '2026-11-30' });
      expect(result?.totalReceivable).toBe(99.5);
    });
  });

  describe('BadPathTests', () => {
    it('should fallback to offline cache on HTTP status 0 for purchases, cutoffs, cutoff detail, and pending collections', () => {
      // Arrange
      const purchases = [{ id: 'pur-1', ticketCode: 'TCK-01' } as PurchaseRecord];
      const overview = { generatedListsCount: 2, clients: [] } as unknown as CutoffOverview;
      const detail = { cutoffId: 'cut-1', totalPayable: 142.78 } as CutoffDetail;
      const pending = { cutOffId: 'cut-1', totalDueToday: 143.19 } as CollectionPendingSummary;

      service.listPurchases('cli-1').subscribe();
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/store/purchases` && req.params.get('clientId') === 'cli-1')
        .flush(purchases);

      service.getCutoffs('2026-10-25').subscribe();
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/store/cutoffs` && req.params.get('cycle') === '2026-10-25')
        .flush(overview);

      service.getCutoffDetail('cut-1').subscribe();
      httpMock.expectOne(`${environment.apiUrl}/store/cutoffs/cut-1`).flush(detail);

      service.getPendingCollection('cli-1').subscribe();
      httpMock.expectOne(`${environment.apiUrl}/store/collections/client/cli-1`).flush(pending);

      let cachedPurchases: PurchaseRecord[] = [];
      let cachedOverview: CutoffOverview | undefined;
      let cachedDetail: CutoffDetail | undefined;
      let cachedPending: CollectionPendingSummary | undefined;

      // Act
      service.listPurchases('cli-1').subscribe((res) => {
        cachedPurchases = res;
      });
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/store/purchases`)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Offline' });

      service.getCutoffs('2026-10-25').subscribe((res) => {
        cachedOverview = res;
      });
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/store/cutoffs`)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Offline' });

      service.getCutoffDetail('cut-1').subscribe((res) => {
        cachedDetail = res;
      });
      httpMock
        .expectOne(`${environment.apiUrl}/store/cutoffs/cut-1`)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Offline' });

      service.getPendingCollection('cli-1').subscribe((res) => {
        cachedPending = res;
      });
      httpMock
        .expectOne(`${environment.apiUrl}/store/collections/client/cli-1`)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Offline' });

      // Assert
      expect(connectivity.isOnline()).toBeFalse();
      expect(cachedPurchases).toEqual(purchases);
      expect(cachedOverview).toEqual(overview);
      expect(cachedDetail).toEqual(detail);
      expect(cachedPending).toEqual(pending);
    });

    it('should propagate HTTP 422 errors on purchase or payment mutations', () => {
      // Arrange
      let errorStatus = 0;

      // Act
      service
        .registerPayment({
          cutOffId: 'cut-1',
          amountReceived: 10,
          paymentMethod: 'EFECTIVO',
          operationNumber: null,
        })
        .subscribe({
          error: (err) => {
            errorStatus = err.status;
          },
        });
      httpMock
        .expectOne(`${environment.apiUrl}/store/payments`)
        .flush({ message: 'No se aceptan pagos parciales' }, { status: 422, statusText: 'Unprocessable' });

      // Assert
      expect(errorStatus).toBe(422);
    });
  });

  describe('NeutralPathTests', () => {
    it('should omit optional query params and referenceDate when not provided', () => {
      // Arrange
      userSignal.set(null);

      // Act
      service.listPurchases().subscribe();
      const purReq = httpMock.expectOne(`${environment.apiUrl}/store/purchases`);

      service.getCutoffs().subscribe();
      const cutReq = httpMock.expectOne(`${environment.apiUrl}/store/cutoffs`);

      service.generateCutoffs().subscribe();
      const genReq = httpMock.expectOne(`${environment.apiUrl}/store/cutoffs/generate`);

      service.generateCutoffs('').subscribe();
      const emptyStrGenReq = httpMock.expectOne(`${environment.apiUrl}/store/cutoffs/generate`);

      service.generateCutoffs({}).subscribe();
      const emptyObjGenReq = httpMock.expectOne(`${environment.apiUrl}/store/cutoffs/generate`);

      // Assert
      expect(purReq.request.params.keys()).toEqual([]);
      expect(cutReq.request.params.keys()).toEqual([]);
      expect(genReq.request.body).toEqual({});
      expect(emptyStrGenReq.request.body).toEqual({});
      expect(emptyObjGenReq.request.body).toEqual({});
      purReq.flush([]);
      cutReq.flush({ clients: [] });
      genReq.flush({ clients: [] });
      emptyStrGenReq.flush({ clients: [] });
      emptyObjGenReq.flush({ clients: [] });
      expect(localStorage.getItem('credi_offline_cache_v1:anon:purchases_all')).toBeTruthy();
      expect(localStorage.getItem('credi_offline_cache_v1:anon:cutoffs_latest')).toBeTruthy();
    });

    it('should use user.id as cache scope when storeId is null', () => {
      // Arrange
      userSignal.set({
        id: 'u-fallback',
        role: 'CLIENTE',
        storeId: null,
        storeName: null,
        clientId: 'cli-1',
        clientCode: 'CLI-001',
        email: 'cli@credi.pe',
        fullName: 'Cliente Uno',
      });

      // Act
      service.listPurchases().subscribe();
      const req = httpMock.expectOne(`${environment.apiUrl}/store/purchases`);
      req.flush([]);

      // Assert
      expect(localStorage.getItem('credi_offline_cache_v1:u-fallback:purchases_all')).toBeTruthy();
    });
  });
});
