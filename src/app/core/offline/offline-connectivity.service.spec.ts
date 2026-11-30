/**
 * Unit test suite for OfflineConnectivityService.
 * Verifies live window online/offline listeners, navigator.onLine synchronization, and cleanup.
 */
import { TestBed } from '@angular/core/testing';
import { OfflineConnectivityService } from './offline-connectivity.service';

describe('OfflineConnectivityService', () => {
  let service: OfflineConnectivityService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(OfflineConnectivityService);
  });

  describe('GoodPathTests', () => {
    it('should toggle isOnline and isOffline signals when window online and offline events fire', () => {
      // Arrange
      service.reportNetworkState(true);

      // Act
      window.dispatchEvent(new Event('offline'));
      const afterOffline = { online: service.isOnline(), offline: service.isOffline() };
      window.dispatchEvent(new Event('online'));
      const afterOnline = { online: service.isOnline(), offline: service.isOffline() };

      // Assert
      expect(afterOffline).toEqual({ online: false, offline: true });
      expect(afterOnline).toEqual({ online: true, offline: false });
    });

    it('should synchronize connectivity state from navigator.onLine on refreshFromNavigator', () => {
      // Arrange
      const onLineSpy = spyOnProperty(navigator, 'onLine', 'get').and.returnValue(true);

      // Act
      const resultOnline = service.refreshFromNavigator();
      onLineSpy.and.returnValue(false);
      const resultOffline = service.refreshFromNavigator();

      // Assert
      expect(resultOnline).toBeTrue();
      expect(resultOffline).toBeFalse();
      expect(service.isOnline()).toBeFalse();
      expect(service.isOffline()).toBeTrue();
    });
  });

  describe('BadPathTests', () => {
    it('should transition to offline state immediately when reportNetworkState(false) reports an outage', () => {
      // Arrange
      service.reportNetworkState(true);

      // Act
      service.reportNetworkState(false);

      // Assert
      expect(service.isOnline()).toBeFalse();
      expect(service.isOffline()).toBeTrue();
    });
  });

  describe('NeutralPathTests', () => {
    it('should unregister window event listeners when the injector is destroyed', () => {
      // Arrange
      service.reportNetworkState(true);
      const trackedService = service;

      // Act
      TestBed.resetTestingModule();
      window.dispatchEvent(new Event('offline'));

      // Assert
      expect(trackedService.isOnline()).toBeTrue();
    });
  });
});
