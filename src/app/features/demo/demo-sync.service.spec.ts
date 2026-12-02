/**
 * Unit test suite for DemoSyncService verifying cross-tab cleanup and reload on database restore.
 */
import { TestBed } from '@angular/core/testing';
import {
  DEMO_CHANNEL_FACTORY,
  DEMO_PATHNAME,
  DEMO_RELOAD,
  DemoSyncService,
} from './demo-sync.service';

class FakeChannel {
  onmessage: ((event: MessageEvent) => void) | null = null;
  readonly postMessage = jasmine.createSpy('postMessage');

  emit(data: unknown): void {
    this.onmessage?.({ data } as MessageEvent);
  }
}

describe('DemoSyncService', () => {
  let channel: FakeChannel;
  let reload: jasmine.Spy;
  let pathname: string;

  function setup(channelAvailable = true): DemoSyncService {
    channel = new FakeChannel();
    reload = jasmine.createSpy('reload');
    pathname = '/store/clients';
    TestBed.configureTestingModule({
      providers: [
        {
          provide: DEMO_CHANNEL_FACTORY,
          useValue: () => (channelAvailable ? (channel as unknown as BroadcastChannel) : null),
        },
        { provide: DEMO_RELOAD, useValue: reload },
        { provide: DEMO_PATHNAME, useValue: () => pathname },
      ],
    });
    return TestBed.inject(DemoSyncService);
  }

  function seedStorage(): void {
    localStorage.setItem('credi_offline_queue_v1', '[]');
    localStorage.setItem('credi_offline_cache_v1:clients', '[]');
    localStorage.setItem('credi_offline_cache_v1:products', '[]');
    localStorage.setItem('credi_unrelated', 'keep');
    sessionStorage.setItem('credi_pos_draft_v1', '{}');
  }

  afterEach(() => {
    localStorage.removeItem('credi_offline_queue_v1');
    localStorage.removeItem('credi_offline_cache_v1:clients');
    localStorage.removeItem('credi_offline_cache_v1:products');
    localStorage.removeItem('credi_unrelated');
    sessionStorage.removeItem('credi_pos_draft_v1');
  });

  describe('GoodPathTests', () => {
    it('should clear offline queue, caches and POS draft then reload on a restored message', () => {
      // Arrange
      const service = setup();
      seedStorage();
      service.listen();

      // Act
      channel.emit({ type: 'restored', name: 'paso-3' });

      // Assert
      expect(localStorage.getItem('credi_offline_queue_v1')).toBeNull();
      expect(localStorage.getItem('credi_offline_cache_v1:clients')).toBeNull();
      expect(localStorage.getItem('credi_offline_cache_v1:products')).toBeNull();
      expect(sessionStorage.getItem('credi_pos_draft_v1')).toBeNull();
      expect(localStorage.getItem('credi_unrelated')).toBe('keep');
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('should post a restored message with the checkpoint name', () => {
      // Arrange
      const service = setup();

      // Act
      service.notifyRestored('paso-2');

      // Assert
      expect(channel.postMessage).toHaveBeenCalledWith({ type: 'restored', name: 'paso-2' });
    });
  });

  describe('BadPathTests', () => {
    it('should ignore restored messages while the current path is the demo console', () => {
      // Arrange
      const service = setup();
      seedStorage();
      service.listen();
      pathname = '/demo';

      // Act
      channel.emit({ type: 'restored', name: 'paso-3' });

      // Assert
      expect(reload).not.toHaveBeenCalled();
      expect(localStorage.getItem('credi_offline_queue_v1')).toBe('[]');
    });

    it('should ignore unrelated or malformed messages', () => {
      // Arrange
      const service = setup();
      seedStorage();
      service.listen();

      // Act
      channel.emit({ type: 'other' });
      channel.emit(null);
      channel.emit('restored');

      // Assert
      expect(reload).not.toHaveBeenCalled();
      expect(localStorage.getItem('credi_offline_queue_v1')).toBe('[]');
    });

    it('should be a no-op without BroadcastChannel support', () => {
      // Arrange
      const service = setup(false);

      // Act
      const act = (): void => {
        service.listen();
        service.notifyRestored('paso-1');
      };

      // Assert
      expect(act).not.toThrow();
      expect(reload).not.toHaveBeenCalled();
      expect(channel.postMessage).not.toHaveBeenCalled();
    });
  });

  describe('NeutralPathTests', () => {
    it('should register the listener only once when listen is called repeatedly', () => {
      // Arrange
      const service = setup();
      service.listen();
      const handler = channel.onmessage;

      // Act
      service.listen();

      // Assert
      expect(channel.onmessage).toBe(handler);
    });
  });
});
