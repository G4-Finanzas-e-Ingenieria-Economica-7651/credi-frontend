/**
 * Unit test suite for DemoApiService verifying URLs, methods, the X-Demo-Key header and key storage.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { DEMO_KEY_STORAGE_KEY, DemoApiService, demoCheckpointName } from './demo-api.service';

describe('DemoApiService', () => {
  let service: DemoApiService;
  let httpMock: HttpTestingController;

  function setup(storedKey?: string): void {
    localStorage.removeItem(DEMO_KEY_STORAGE_KEY);
    if (storedKey) {
      localStorage.setItem(DEMO_KEY_STORAGE_KEY, storedKey);
    }
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DemoApiService);
    httpMock = TestBed.inject(HttpTestingController);
  }

  afterEach(() => {
    httpMock.verify();
    localStorage.removeItem(DEMO_KEY_STORAGE_KEY);
  });

  describe('GoodPathTests', () => {
    it('should GET /api/demo/status sending the stored X-Demo-Key header', () => {
      // Arrange
      setup('clave-1');

      // Act
      service.status().subscribe();
      const req = httpMock.expectOne('/api/demo/status');

      // Assert
      expect(req.request.method).toBe('GET');
      expect(req.request.headers.get('X-Demo-Key')).toBe('clave-1');
      req.flush({});
    });

    it('should PUT /api/demo/checkpoints/{name}?step=N with the key header', () => {
      // Arrange
      setup('clave-1');

      // Act
      service.saveCheckpoint('paso-4', 4).subscribe();
      const req = httpMock.expectOne((r) => r.url === '/api/demo/checkpoints/paso-4');

      // Assert
      expect(req.request.method).toBe('PUT');
      expect(req.request.params.get('step')).toBe('4');
      expect(req.request.headers.get('X-Demo-Key')).toBe('clave-1');
      req.flush({ name: 'paso-4', step: 4, createdAt: '2026-12-02T10:00:00Z' });
    });

    it('should POST /api/demo/checkpoints/{name}/restore with the key header', () => {
      // Arrange
      setup('clave-1');

      // Act
      service.restoreCheckpoint('paso-4').subscribe();
      const req = httpMock.expectOne('/api/demo/checkpoints/paso-4/restore');

      // Assert
      expect(req.request.method).toBe('POST');
      expect(req.request.headers.get('X-Demo-Key')).toBe('clave-1');
      req.flush({});
    });

    it('should POST /api/demo/reset with the key header', () => {
      // Arrange
      setup('clave-1');

      // Act
      service.reset().subscribe();
      const req = httpMock.expectOne('/api/demo/reset');

      // Assert
      expect(req.request.method).toBe('POST');
      expect(req.request.headers.get('X-Demo-Key')).toBe('clave-1');
      req.flush({});
    });

    it('should GET /api/health without the demo key header', () => {
      // Arrange
      setup('clave-1');

      // Act
      service.health().subscribe();
      const req = httpMock.expectOne('/api/health');

      // Assert
      expect(req.request.method).toBe('GET');
      expect(req.request.headers.has('X-Demo-Key')).toBeFalse();
      req.flush({ status: 'UP' });
    });

    it('should persist the key in localStorage and send the new value', () => {
      // Arrange
      setup();

      // Act
      service.setKey('  nueva  ');
      service.status().subscribe();
      const req = httpMock.expectOne('/api/demo/status');

      // Assert
      expect(localStorage.getItem(DEMO_KEY_STORAGE_KEY)).toBe('nueva');
      expect(service.key()).toBe('nueva');
      expect(req.request.headers.get('X-Demo-Key')).toBe('nueva');
      req.flush({});
    });

    it('should build checkpoint names from the step index', () => {
      // Arrange: afterEach verifies the HTTP mock, so the module must be configured (test order is random)
      setup();

      // Act / Assert
      expect(demoCheckpointName(7)).toBe('paso-7');
    });
  });

  describe('NeutralPathTests', () => {
    it('should expose a null key when nothing is stored', () => {
      // Arrange
      setup();

      // Assert
      expect(service.key()).toBeNull();
    });

    it('should clear the key from storage and state', () => {
      // Arrange
      setup('clave-1');

      // Act
      service.clearKey();

      // Assert
      expect(service.key()).toBeNull();
      expect(localStorage.getItem(DEMO_KEY_STORAGE_KEY)).toBeNull();
    });

    it('should treat a blank key as removal', () => {
      // Arrange
      setup('clave-1');

      // Act
      service.setKey('   ');

      // Assert
      expect(service.key()).toBeNull();
      expect(localStorage.getItem(DEMO_KEY_STORAGE_KEY)).toBeNull();
    });
  });
});
