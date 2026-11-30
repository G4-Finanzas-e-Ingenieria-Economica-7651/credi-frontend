/**
 * Unit test suite for OfflineQueueService.
 * Verifies persistent localStorage queueing, re-instantiation hydration, dequeueing, and POS sync replay.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { CreatePurchaseRequest, PurchaseRecord } from '../models/domain.models';
import { OfflineConnectivityService } from './offline-connectivity.service';
import { OfflineQueueService, OfflineSyncSummary } from './offline-queue.service';

describe('OfflineQueueService', () => {
  let service: OfflineQueueService;
  let connectivity: OfflineConnectivityService;
  let httpMock: HttpTestingController;

  const samplePayload: CreatePurchaseRequest = {
    clientId: 'cli-1',
    modality: 'PAGO_UNICO',
    installments: 1,
    purchaseDateTime: '2026-11-22T10:15',
    items: [{ productId: 'prod-1', quantity: 0.5 }],
  };

  const samplePurchaseRecord: PurchaseRecord = {
    id: 'pur-1',
    ticketCode: 'TCK-001',
    summaryDescription: 'Azucar rubia',
    purchaseDateTime: '2026-11-22T10:15:00',
    currency: 'PEN',
    modality: 'PAGO_UNICO',
    installments: 1,
    totalCredit: 4.75,
    status: 'PENDIENTE',
    firstPaymentDate: '2026-12-05',
    constantInstallment: null,
    graceDays: 13,
    newAvailableCredit: 495.25,
    details: [],
    schedule: [],
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(OfflineQueueService);
    connectivity = TestBed.inject(OfflineConnectivityService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  describe('GoodPathTests', () => {
    it('should enqueue POS purchases, persist across service re-instantiation, and remove cleanly', () => {
      // Arrange
      const params = {
        userId: 'user-store-1',
        storeId: 'store-1',
        clientName: 'Maria Mendoza',
        totalAmount: 4.75,
        currency: 'PEN' as const,
        payload: samplePayload,
      };

      // Act
      const created = service.enqueuePurchase(params);
      expect(service.totalCount()).toBe(1);
      expect(service.countForUser('user-store-1')).toBe(1);
      expect(service.lastSyncMessage()).toContain('Maria Mendoza');

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()],
      });
      const reloadedService = TestBed.inject(OfflineQueueService);
      const reloadedItems = reloadedService.itemsForUser('user-store-1');
      reloadedService.remove(created.id);

      // Assert
      expect(reloadedItems.length).toBe(1);
      expect(reloadedItems[0].id).toBe(created.id);
      expect(reloadedItems[0].payload.items[0].quantity).toBe(0.5);
      expect(reloadedService.totalCount()).toBe(0);
    });

    it('should replay queued purchases via POST /api/store/purchases and clear synced entries', () => {
      // Arrange
      spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
      const queued = service.enqueuePurchase({
        userId: 'user-1',
        storeId: 'store-1',
        clientName: 'Maria Mendoza',
        totalAmount: 19.5,
        currency: 'PEN',
        payload: samplePayload,
      });
      let summary: OfflineSyncSummary | undefined;

      // Act
      service.syncAll('user-1').subscribe((res) => {
        summary = res;
      });
      const req = httpMock.expectOne(`${environment.apiUrl}/store/purchases`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ ...samplePayload, offlineSync: true });
      req.flush(samplePurchaseRecord);
      const syncedListAfter = service.recentlySyncedPurchases();
      const consumed = service.consumeSyncedNotice(queued.id);

      // Assert
      expect(summary).toEqual({ synced: 1, failed: 0, remaining: 0 });
      expect(service.totalCount()).toBe(0);
      expect(service.isSyncing()).toBeFalse();
      expect(service.lastSyncMessage()).toContain('1 venta enviada');
      expect(syncedListAfter.length).toBe(1);
      expect(syncedListAfter[0].queuedId).toBe(queued.id);
      expect(syncedListAfter[0].ticketCode).toBe('TCK-001');
      expect(consumed?.ticketCode).toBe('TCK-001');
      expect(service.recentlySyncedPurchases().length).toBe(0);
    });
  });

  describe('BadPathTests', () => {
    it('should recover to an empty queue when stored localStorage JSON is corrupt or non-array', () => {
      // Arrange
      localStorage.setItem('credi_offline_queue_v1', '{invalid-json');
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()],
      });
      const corruptService = TestBed.inject(OfflineQueueService);

      localStorage.setItem('credi_offline_queue_v1', JSON.stringify({ not: 'an-array' }));
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()],
      });
      const objectService = TestBed.inject(OfflineQueueService);

      // Act
      const corruptCount = corruptService.totalCount();
      const objectCount = objectService.totalCount();

      // Assert
      expect(corruptCount).toBe(0);
      expect(objectCount).toBe(0);
    });

    it('should retain failed items with incremented attempts and handle partial sync failures', () => {
      // Arrange
      spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
      service.enqueuePurchase({
        userId: 'user-1',
        storeId: 'store-1',
        clientName: 'Cliente Uno',
        totalAmount: 10,
        currency: 'PEN',
        payload: samplePayload,
      });
      service.enqueuePurchase({
        userId: 'user-1',
        storeId: 'store-1',
        clientName: 'Cliente Dos',
        totalAmount: 20,
        currency: 'PEN',
        payload: { ...samplePayload, clientId: 'cli-2' },
      });
      let summary: OfflineSyncSummary | undefined;

      // Act
      service.syncAll('user-1').subscribe((res) => {
        summary = res;
      });
      const firstReq = httpMock.expectOne(`${environment.apiUrl}/store/purchases`);
      firstReq.flush(samplePurchaseRecord);
      const secondReq = httpMock.expectOne(`${environment.apiUrl}/store/purchases`);
      secondReq.error(new ProgressEvent('error'), { status: 0, statusText: 'Offline' });

      // Assert
      expect(summary).toEqual({ synced: 1, failed: 1, remaining: 1 });
      expect(connectivity.isOnline()).toBeFalse();
      expect(service.items()[0].attempts).toBe(1);
      expect(service.items()[0].lastError).toBe('Sin conexion al servidor');
      expect(service.lastSyncMessage()).toContain('Se sincronizaron 1 ventas; 1 pendientes');
    });

    it('should record backend validation error message when queued purchase returns HTTP 422', () => {
      // Arrange
      spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
      service.enqueuePurchase({
        userId: 'user-1',
        storeId: 'store-1',
        clientName: 'Cliente Tres',
        totalAmount: 500,
        currency: 'PEN',
        payload: samplePayload,
      });
      let summary: OfflineSyncSummary | undefined;

      // Act
      service.syncAll('user-1').subscribe((res) => {
        summary = res;
      });
      const req = httpMock.expectOne(`${environment.apiUrl}/store/purchases`);
      req.flush({ message: 'Linea de credito insuficiente' }, { status: 422, statusText: 'Unprocessable' });

      // Assert
      expect(summary).toEqual({ synced: 0, failed: 1, remaining: 1 });
      expect(service.items()[0].lastError).toBe('Linea de credito insuficiente');
      expect(service.lastSyncMessage()).toContain('No se pudo sincronizar la cola');
    });
  });

  describe('NeutralPathTests', () => {
    it('should filter by userId, skip syncAll when offline or empty, and clear status message', () => {
      // Arrange
      service.enqueuePurchase({
        userId: 'user-a',
        storeId: 'store-1',
        clientName: 'Cliente A',
        totalAmount: 15,
        currency: 'PEN',
        payload: samplePayload,
      });
      spyOn(connectivity, 'refreshFromNavigator').and.returnValue(false);
      let emptyUserItems: unknown[] = [];
      let offlineSyncSummary: OfflineSyncSummary | undefined;
      let emptyQueueSummary: OfflineSyncSummary | undefined;

      // Act
      emptyUserItems = service.itemsForUser(null);
      service.syncAll('user-a').subscribe((res) => {
        offlineSyncSummary = res;
      });
      service.syncAll('user-missing').subscribe((res) => {
        emptyQueueSummary = res;
      });
      service.clearStatusMessage();

      // Assert
      expect(emptyUserItems).toEqual([]);
      expect(offlineSyncSummary).toEqual({ synced: 0, failed: 0, remaining: 1 });
      expect(emptyQueueSummary).toEqual({ synced: 0, failed: 0, remaining: 0 });
      expect(service.lastSyncMessage()).toBeNull();
    });

    it('should return null when consuming an absent queuedId and skip overlapping syncAll calls', () => {
      // Arrange
      spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
      service.enqueuePurchase({
        userId: 'user-a',
        storeId: 'store-1',
        clientName: 'Cliente A',
        totalAmount: 15,
        currency: 'PEN',
        payload: samplePayload,
      });
      let overlappingSummary: OfflineSyncSummary | undefined;

      // Act
      const absentNotice = service.consumeSyncedNotice('missing-id');
      service.syncAll('user-a').subscribe();
      service.syncAll('user-a').subscribe((res) => {
        overlappingSummary = res;
      });
      const req = httpMock.expectOne(`${environment.apiUrl}/store/purchases`);
      req.flush(samplePurchaseRecord);

      // Assert
      expect(absentNotice).toBeNull();
      expect(overlappingSummary).toEqual({ synced: 0, failed: 0, remaining: 1 });
    });
  });
});
