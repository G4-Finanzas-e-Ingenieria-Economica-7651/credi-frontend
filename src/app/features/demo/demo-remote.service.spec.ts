/**
 * Unit test suite for DemoRemoteService (console side): pings, presence of app tabs, runs and results.
 */
import { discardPeriodicTasks, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { DemoOp } from '../../core/demo/demo-protocol';
import {
  DEMO_NO_APP_AFTER_MS,
  DEMO_PING_INTERVAL_MS,
  DEMO_PRESENCE_TTL_MS,
  DEMO_RUN_TIMEOUT_MS,
  DemoRemoteService,
} from './demo-remote.service';
import { DEMO_CHANNEL_FACTORY } from './demo-sync.service';

class FakeChannel {
  onmessage: ((event: MessageEvent) => void) | null = null;
  readonly postMessage = jasmine.createSpy('postMessage');
  readonly close = jasmine.createSpy('close');

  emit(data: unknown): void {
    this.onmessage?.({ data } as MessageEvent);
  }

  sent(type: string): Record<string, unknown>[] {
    return this.postMessage.calls
      .allArgs()
      .map((args) => args[0] as Record<string, unknown>)
      .filter((m) => m['type'] === type);
  }
}

const OPS: readonly DemoOp[] = [{ op: 'navigate', url: '/store/pos' }];

describe('DemoRemoteService', () => {
  let channel: FakeChannel | null;
  let service: DemoRemoteService;

  function setup(withChannel = true): void {
    channel = withChannel ? new FakeChannel() : null;
    TestBed.configureTestingModule({
      providers: [{ provide: DEMO_CHANNEL_FACTORY, useValue: () => channel as unknown as BroadcastChannel }],
    });
    service = TestBed.inject(DemoRemoteService);
    service.start();
  }

  function presence(tabId: string, visible: boolean, state: 'tienda' | 'cliente' | 'admin' | 'guest', activeAt?: number) {
    channel?.emit({ type: 'demo-presence', tabId, visible, state, path: '/x', activeAt });
  }

  function lastRunId(): string {
    const runs = channel?.sent('demo-run') ?? [];
    return runs[runs.length - 1]['runId'] as string;
  }

  describe('Presence', () => {
    it('should ping at start and every interval, and close the channel on stop', fakeAsync(() => {
      // Arrange
      setup();

      // Assert
      expect(channel?.sent('demo-ping').length).toBe(1);

      // Act
      tick(DEMO_PING_INTERVAL_MS * 2);

      // Assert
      expect(channel?.sent('demo-ping').length).toBe(3);

      // Act
      service.stop();
      tick(DEMO_PING_INTERVAL_MS * 2);

      // Assert
      expect(channel?.sent('demo-ping').length).toBe(3);
      expect(channel?.close).toHaveBeenCalled();
    }));

    it('should expose the visible tab and forget tabs that stop answering', fakeAsync(() => {
      // Arrange
      setup();
      presence('t1', true, 'tienda');
      presence('t2', false, 'cliente');

      // Assert
      expect(service.visibleTab()?.state).toBe('tienda');
      expect(service.tabs().length).toBe(2);

      // Act: t2 keeps answering, t1 goes silent
      tick(DEMO_PRESENCE_TTL_MS - 1000);
      presence('t2', false, 'cliente');
      tick(DEMO_PING_INTERVAL_MS * 2);

      // Assert
      expect(service.visibleTab()).toBeNull();
      expect(service.tabs().map((t) => t.tabId)).toEqual(['t2']);
      service.stop();
      discardPeriodicTasks();
    }));

    it('should follow the visible tab when the presenter switches tabs', fakeAsync(() => {
      // Arrange
      setup();
      presence('t1', true, 'tienda');
      presence('t2', false, 'cliente');

      // Act
      presence('t1', false, 'tienda');
      presence('t2', true, 'cliente');

      // Assert
      expect(service.visibleTab()?.state).toBe('cliente');
      service.stop();
      discardPeriodicTasks();
    }));

    it('should follow the latest activation, ignore older ping replies and show a reloaded tab immediately', fakeAsync(() => {
      setup();
      presence('store', true, 'tienda', 10);
      presence('customer', true, 'cliente', 20);
      presence('store', true, 'tienda', 10);
      expect(service.visibleTab()?.tabId).toBe('customer');

      presence('store', false, 'tienda', 10);
      presence('customer', false, 'cliente', 20);
      expect(service.visibleTab()).toBeNull();
      presence('customer-reloaded', true, 'cliente');
      expect(service.visibleTab()?.tabId).toBe('customer-reloaded');
      service.stop();
    }));
  });

  describe('Runs', () => {
    it('should post a run with the key, window and ops and report ok', fakeAsync(() => {
      // Arrange
      setup();
      presence('t1', true, 'tienda');

      // Act
      service.run('pos-bloqueos.carlos', 'tienda', OPS);

      // Assert
      expect(channel?.sent('demo-run')).toEqual([
        jasmine.objectContaining({ key: 'pos-bloqueos.carlos', window: 'tienda', ops: OPS }),
      ]);
      expect(service.state().status).toBe('running');

      // Act
      channel?.emit({ type: 'demo-run-result', runId: lastRunId(), status: 'ok' });

      // Assert
      expect(service.state().status).toBe('ok');
      service.stop();
      discardPeriodicTasks();
    }));

    it('should keep the state as wrong-tab with what is needed, then ok once a tab runs it', fakeAsync(() => {
      // Arrange
      setup();
      presence('t1', true, 'cliente');
      service.run('k.a', 'tienda', OPS);

      // Act
      channel?.emit({
        type: 'demo-run-result',
        runId: lastRunId(),
        status: 'wrong-tab',
        needs: 'tienda',
        actual: 'cliente',
      });

      // Assert
      expect(service.state()).toEqual(
        jasmine.objectContaining({ status: 'wrong-tab', needs: 'tienda', actual: 'cliente' }),
      );

      // Act
      tick(DEMO_RUN_TIMEOUT_MS + 1000);

      // Assert: a wrong-tab run waits for the presenter and never times out into an error
      expect(service.state().status).toBe('wrong-tab');

      // Act
      channel?.emit({ type: 'demo-run-result', runId: lastRunId(), status: 'ok' });

      // Assert
      expect(service.state().status).toBe('ok');
      service.stop();
      discardPeriodicTasks();
    }));

    it('should report an error with the field label and detail', fakeAsync(() => {
      // Arrange
      setup();
      presence('t1', true, 'tienda');
      service.run('k.a', 'tienda', OPS);

      // Act
      channel?.emit({
        type: 'demo-run-result',
        runId: lastRunId(),
        status: 'error',
        field: 'DNI / CE',
        detail: 'No apareció «x»',
      });

      // Assert
      expect(service.state()).toEqual(
        jasmine.objectContaining({ status: 'error', field: 'DNI / CE', detail: 'No apareció «x»' }),
      );
      service.stop();
      discardPeriodicTasks();
    }));

    it('should ignore results of an older run', fakeAsync(() => {
      // Arrange
      setup();
      presence('t1', true, 'tienda');
      service.run('k.a', 'tienda', OPS);
      const first = lastRunId();
      service.run('k.b', 'tienda', OPS);

      // Act
      channel?.emit({ type: 'demo-run-result', runId: first, status: 'ok' });

      // Assert
      expect(service.state().status).toBe('running');
      expect(channel?.sent('demo-cancel')).toEqual([{ type: 'demo-cancel', runId: first }]);
      service.stop();
      discardPeriodicTasks();
    }));

    it('should report no app when nothing answers', fakeAsync(() => {
      // Arrange
      setup();

      // Act
      service.run('k.a', 'tienda', OPS);
      tick(DEMO_NO_APP_AFTER_MS + 10);

      // Assert
      expect(service.state().status).toBe('no-app');
      service.stop();
      discardPeriodicTasks();
    }));

    it('should not report no app while a tab is visible', fakeAsync(() => {
      // Arrange
      setup();
      presence('t1', true, 'tienda');

      // Act
      service.run('k.a', 'tienda', OPS);
      tick(DEMO_NO_APP_AFTER_MS + 10);
      presence('t1', true, 'tienda');

      // Assert
      expect(service.state().status).toBe('running');
      service.stop();
      discardPeriodicTasks();
    }));

    it('should turn a run that never answers into an error', fakeAsync(() => {
      // Arrange
      setup();
      presence('t1', true, 'tienda');
      service.run('k.a', 'tienda', OPS);

      // Act
      tick(DEMO_RUN_TIMEOUT_MS + 10);

      // Assert
      expect(service.state().status).toBe('error');
      service.stop();
      discardPeriodicTasks();
    }));

    it('should cancel a run in the app tabs and go idle', fakeAsync(() => {
      // Arrange
      setup();
      presence('t1', true, 'tienda');
      service.run('k.a', 'tienda', OPS);
      const runId = lastRunId();

      // Act
      service.cancel();

      // Assert
      expect(channel?.sent('demo-cancel')).toEqual([{ type: 'demo-cancel', runId }]);
      expect(service.state().status).toBe('idle');
      service.stop();
      discardPeriodicTasks();
    }));

    it('should not send cancel for a finished run', fakeAsync(() => {
      // Arrange
      setup();
      presence('t1', true, 'tienda');
      service.run('k.a', 'tienda', OPS);
      channel?.emit({ type: 'demo-run-result', runId: lastRunId(), status: 'ok' });

      // Act
      service.cancel();

      // Assert
      expect(channel?.sent('demo-cancel')).toEqual([]);
      service.stop();
      discardPeriodicTasks();
    }));

    it('should degrade to no-app when BroadcastChannel is unavailable', fakeAsync(() => {
      // Arrange
      setup(false);

      // Act
      service.run('k.a', 'tienda', OPS);
      tick(DEMO_NO_APP_AFTER_MS + 10);

      // Assert
      expect(service.state().status).toBe('no-app');
      service.stop();
      discardPeriodicTasks();
    }));
  });
});
