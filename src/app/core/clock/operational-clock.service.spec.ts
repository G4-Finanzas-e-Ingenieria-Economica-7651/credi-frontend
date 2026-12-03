/**
 * Unit test suite for OperationalClockService.
 * Verifies /api/health synchronization, server offset calculation, fixedClock mode, formatting helpers, and offline fallback.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { HealthStatusResponse } from '../models/domain.models';
import { OperationalClockService } from './operational-clock.service';

describe('OperationalClockService', () => {
  let service: OperationalClockService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    service = TestBed.inject(OperationalClockService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  describe('GoodPathTests', () => {
    it('should sync GET /api/health on startup, set fixedClock mode, and format operational labels', () => {
      // Arrange
      const startupReq = httpMock.expectOne(`${environment.apiUrl}/health`);
      const payload: HealthStatusResponse = {
        status: 'UP',
        serverTime: '2026-11-28T14:05:09',
        operationalDate: '2026-11-28',
        fixedClock: true,
      };

      // Act
      startupReq.flush(payload);
      const nowDate = service.now();
      const inputVal = service.nowLocalInputValue();
      const headerLabel = service.todayLabel();
      const dateLabel = service.operationalDateLabel();

      // Assert
      expect(startupReq.request.method).toBe('GET');
      expect(service.isFixedClock()).toBeTrue();
      expect(service.operationalDate()).toBe('2026-11-28');
      expect(service.syncVersion()).toBe(1);
      expect(nowDate.getFullYear()).toBe(2026);
      expect(nowDate.getMonth()).toBe(10);
      expect(nowDate.getDate()).toBe(28);
      expect(inputVal).toBe('2026-11-28T14:05:09');
      expect(headerLabel).toBe('28/11/2026 · 14:05');
      expect(dateLabel).toBe('28/11/2026');
    });

    it('should compute wall-clock offsetMs when fixedClock is false and allow manual re-sync', () => {
      // Arrange
      const startupReq = httpMock.expectOne(`${environment.apiUrl}/health`);
      startupReq.flush({ status: 'UP' } satisfies HealthStatusResponse);
      const beforeVersion = service.syncVersion();
      const targetMs = Date.now() + 3600000;
      const targetDate = new Date(targetMs);
      const pad = (v: number): string => String(v).padStart(2, '0');
      const serverTime =
        `${targetDate.getFullYear()}-${pad(targetDate.getMonth() + 1)}-${pad(targetDate.getDate())}` +
        `T${pad(targetDate.getHours())}:${pad(targetDate.getMinutes())}:${pad(targetDate.getSeconds())}`;
      let completed = false;

      // Act
      service.sync().subscribe(() => {
        completed = true;
      });
      const resyncReq = httpMock.expectOne(`${environment.apiUrl}/health`);
      resyncReq.flush({
        status: 'UP',
        serverTime,
        operationalDate: `${targetDate.getFullYear()}-${pad(targetDate.getMonth() + 1)}-${pad(targetDate.getDate())}`,
        fixedClock: false,
      } satisfies HealthStatusResponse);

      // Assert
      expect(completed).toBeTrue();
      expect(service.isFixedClock()).toBeFalse();
      expect(service.syncVersion()).toBe(beforeVersion + 1);
      expect(Math.abs(service.offsetMs() - 3600000)).toBeLessThan(5000);
      expect(Math.abs(service.now().getTime() - (Date.now() + service.offsetMs()))).toBeLessThan(
        1000,
      );
    });

    it('should keep ticking live via Date.now() + offsetMs even when fixedClock is true', () => {
      // Arrange
      let fakeNowMs = new Date(2026, 11, 3, 10, 0, 0).getTime();
      spyOn(Date, 'now').and.callFake(() => fakeNowMs);

      const startupReq = httpMock.expectOne(`${environment.apiUrl}/health`);
      startupReq.flush({
        status: 'UP',
        serverTime: '2026-12-03T10:00:00',
        operationalDate: '2026-12-03',
        fixedClock: true,
      } satisfies HealthStatusResponse);

      // Act
      const t0 = service.nowLocalInputValue();
      fakeNowMs += 20 * 60 * 1000; // 20 minutes pass on wall clock
      const t20 = service.nowLocalInputValue();

      // Assert
      expect(service.isFixedClock()).toBeTrue();
      expect(t0).toBe('2026-12-03T10:00:00');
      expect(t20).toBe('2026-12-03T10:20:00');
    });
  });

  describe('BadPathTests', () => {
    it('should fall back safely when offline (HTTP status 0) without throwing', () => {
      // Arrange
      const startupReq = httpMock.expectOne(`${environment.apiUrl}/health`);
      let resyncCompleted = false;

      // Act
      startupReq.error(new ProgressEvent('error'), { status: 0, statusText: 'Offline' });
      service.sync().subscribe(() => {
        resyncCompleted = true;
      });
      const retryReq = httpMock.expectOne(`${environment.apiUrl}/health`);
      retryReq.flush('Service Unavailable', { status: 503, statusText: 'Service Unavailable' });

      // Assert
      expect(resyncCompleted).toBeTrue();
      expect(service.isFixedClock()).toBeFalse();
      expect(service.syncVersion()).toBe(0);
      expect(service.nowLocalInputValue()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
      expect(service.operationalDateLabel()).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    });

    it('should ignore null health payloads and recover when serverTime is malformed', () => {
      // Arrange
      const startupReq = httpMock.expectOne(`${environment.apiUrl}/health`);
      startupReq.flush(null);
      const versionAfterNull = service.syncVersion();

      // Act
      service.sync().subscribe();
      const malformedReq = httpMock.expectOne(`${environment.apiUrl}/health`);
      malformedReq.flush({
        status: 'UP',
        serverTime: 'invalid-timestamp',
        operationalDate: 'bad-date',
        fixedClock: false,
      } satisfies HealthStatusResponse);

      // Assert
      expect(versionAfterNull).toBe(0);
      expect(service.syncVersion()).toBe(1);
      expect(service.isFixedClock()).toBeFalse();
      expect(service.operationalDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });

  describe('NeutralPathTests', () => {
    it('should parse operationalDate alone when serverTime is omitted and support RFC date fallback', () => {
      // Arrange
      const startupReq = httpMock.expectOne(`${environment.apiUrl}/health`);
      startupReq.flush({
        status: 'UP',
        operationalDate: '2026-08-15',
        fixedClock: true,
      } satisfies HealthStatusResponse);
      const dateOnlyLabel = service.operationalDateLabel();

      // Act
      service.sync().subscribe();
      const rfcReq = httpMock.expectOne(`${environment.apiUrl}/health`);
      rfcReq.flush({
        status: 'UP',
        serverTime: '2026-10-10 09:30:00Z',
        fixedClock: false,
      } satisfies HealthStatusResponse);

      // Assert
      expect(dateOnlyLabel).toBe('15/08/2026');
      expect(service.isFixedClock()).toBeFalse();
      expect(service.operationalDate()).toMatch(/^2026-10-/);
      expect(service.todayLabel()).toMatch(/^\d{2}\/\d{2}\/2026 · \d{2}:\d{2}$/);
    });
  });
});
