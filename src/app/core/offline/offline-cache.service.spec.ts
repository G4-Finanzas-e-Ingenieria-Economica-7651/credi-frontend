/**
 * Unit test suite for OfflineCacheService.
 * Verifies scoped JSON localStorage caching, corrupt entry handling, and read-through offline fallback.
 */
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { OfflineCacheService } from './offline-cache.service';
import { OfflineConnectivityService } from './offline-connectivity.service';

describe('OfflineCacheService', () => {
  let service: OfflineCacheService;
  let connectivity: OfflineConnectivityService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(OfflineCacheService);
    connectivity = TestBed.inject(OfflineConnectivityService);
    connectivity.reportNetworkState(true);
  });

  afterEach(() => {
    localStorage.clear();
  });

  describe('GoodPathTests', () => {
    it('should persist and isolate JSON payloads across distinct tenant scopes', () => {
      // Arrange
      const storeOneItems = [{ id: 'p1', code: 'ABA-001' }];
      const storeTwoItems = [{ id: 'p2', code: 'PAN-001' }];

      // Act
      service.set('store-1', 'catalog', storeOneItems);
      service.set('store-2', 'catalog', storeTwoItems);
      const loadedOne = service.get<typeof storeOneItems>('store-1', 'catalog');
      const loadedTwo = service.get<typeof storeTwoItems>('store-2', 'catalog');

      // Assert
      expect(loadedOne).toEqual(storeOneItems);
      expect(loadedTwo).toEqual(storeTwoItems);
    });

    it('should cache live HTTP data in readThrough and return cached snapshot on HTTP status 0', () => {
      // Arrange
      spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
      const reportSpy = spyOn(connectivity, 'reportNetworkState').and.callThrough();
      const livePayload = { count: 4, store: 'Bodega Don Jose' };
      let firstResult: typeof livePayload | undefined;
      let fallbackResult: typeof livePayload | undefined;

      // Act
      service.readThrough('store-1', 'summary', of(livePayload), connectivity).subscribe((res) => {
        firstResult = res;
      });
      service
        .readThrough(
          'store-1',
          'summary',
          throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Offline' })),
          connectivity,
        )
        .subscribe((res) => {
          fallbackResult = res;
        });

      // Assert
      expect(firstResult).toEqual(livePayload);
      expect(fallbackResult).toEqual(livePayload);
      expect(reportSpy).toHaveBeenCalledWith(true);
      expect(reportSpy).toHaveBeenCalledWith(false);
    });

    it('should serve cached data immediately in readThrough when navigator is offline', () => {
      // Arrange
      const cached = ['cached-item'];
      service.set('store-1', 'items', cached);
      spyOn(connectivity, 'refreshFromNavigator').and.returnValue(false);
      let subscribedLive = false;
      const live$ = throwError(() => {
        subscribedLive = true;
        return new Error('Should not run');
      });
      let result: string[] | undefined;

      // Act
      service.readThrough('store-1', 'items', live$, connectivity).subscribe((res) => {
        result = res;
      });

      // Assert
      expect(result).toEqual(cached);
      expect(subscribedLive).toBeFalse();
    });
  });

  describe('BadPathTests', () => {
    it('should return null for corrupt JSON or envelope missing data property', () => {
      // Arrange
      localStorage.setItem('credi_offline_cache_v1:store-1:corrupt', '{bad-json');
      localStorage.setItem('credi_offline_cache_v1:store-1:no-data', JSON.stringify({ updatedAt: '2026-11-22' }));

      // Act
      const corruptVal = service.get('store-1', 'corrupt');
      const missingDataVal = service.get('store-1', 'no-data');

      // Assert
      expect(corruptVal).toBeNull();
      expect(missingDataVal).toBeNull();
    });

    it('should rethrow non-zero HTTP errors and status 0 errors when no cached fallback exists', () => {
      // Arrange
      spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
      service.set('store-1', 'clients', [{ id: 'c1' }]);
      let serverStatus = 0;
      let uncachedOfflineStatus = -1;

      // Act
      service
        .readThrough(
          'store-1',
          'clients',
          throwError(() => new HttpErrorResponse({ status: 500, statusText: 'Server Error' })),
          connectivity,
        )
        .subscribe({
          error: (err: HttpErrorResponse) => {
            serverStatus = err.status;
          },
        });

      service
        .readThrough(
          'store-1',
          'missing-key',
          throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Offline' })),
          connectivity,
        )
        .subscribe({
          error: (err: HttpErrorResponse) => {
            uncachedOfflineStatus = err.status;
          },
        });

      // Assert
      expect(serverStatus).toBe(500);
      expect(uncachedOfflineStatus).toBe(0);
    });

    it('should swallow localStorage quota exceptions cleanly during set', () => {
      // Arrange
      spyOn(Storage.prototype, 'setItem').and.throwError('QuotaExceededError');

      // Act
      const act = () => service.set('store-1', 'big-key', { data: 'large' });

      // Assert
      expect(act).not.toThrow();
    });
  });

  describe('NeutralPathTests', () => {
    it('should return null for missing entries, sanitize segments, and scope removals cleanly', () => {
      // Arrange
      localStorage.setItem('credi_access_token', 'keep-me');
      service.set('store:a/b', 'key:1', { ok: true });
      service.set('store-b', 'key-2', { ok: true });
      service.set('', 'empty-scope', { ok: true });

      // Act
      const missing = service.get('store-a', 'does-not-exist');
      const sanitized = service.get<{ ok: boolean }>('store:a/b', 'key:1');
      const globalFallback = service.get<{ ok: boolean }>('', 'empty-scope');
      service.remove('store:a/b', 'key:1');
      const afterRemove = service.get('store:a/b', 'key:1');
      service.clearScope('store-b');
      const afterClearScope = service.get('store-b', 'key-2');
      service.clearAll();
      const afterClearAll = service.get('', 'empty-scope');

      // Assert
      expect(missing).toBeNull();
      expect(sanitized).toEqual({ ok: true });
      expect(globalFallback).toEqual({ ok: true });
      expect(afterRemove).toBeNull();
      expect(afterClearScope).toBeNull();
      expect(afterClearAll).toBeNull();
      expect(localStorage.getItem('credi_access_token')).toBe('keep-me');
    });
  });
});
