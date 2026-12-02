/**
 * Unit test suite for DemoDriverService: lazy activation by demo key, console exclusion, presence,
 * tab/role selection, pending runs resumed on visibilitychange, results and cancellation.
 */
import { Injector, signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { DEMO_KEY_STORAGE_KEY } from '../../features/demo/demo-api.service';
import { DEMO_CHANNEL_FACTORY, DEMO_PATHNAME } from '../../features/demo/demo-sync.service';
import { AuthService } from '../auth/auth.service';
import { UserRole } from '../models/domain.models';
import {
  DEMO_ACTIVE_TAB_KEY,
  DEMO_PENDING_TTL_MS,
  DEMO_RUN_CLAIMS_KEY,
  DemoDriverService,
} from './demo-driver.service';
import { DEMO_TIMING } from './demo-op-runner';
import { DemoOp, DemoRunMessage, DemoTabRole } from './demo-protocol';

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

describe('DemoDriverService', () => {
  let channel: FakeChannel;
  let role: WritableSignal<UserRole | null>;
  let visibility: DocumentVisibilityState;
  let pathname: string;
  let service: DemoDriverService;
  let router: Router;

  function setup(options: { key?: boolean; role?: UserRole | null } = {}): void {
    channel = new FakeChannel();
    role = signal<UserRole | null>(options.role === undefined ? 'ADMIN_NEGOCIO' : options.role);
    visibility = 'visible';
    pathname = '/store/clients';
    if (options.key !== false) {
      localStorage.setItem(DEMO_KEY_STORAGE_KEY, 'demo-local');
    }
    spyOnProperty(document, 'visibilityState', 'get').and.callFake(() => visibility);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'x', children: [] },
          { path: 'login', children: [] },
          { path: 'store/clients', children: [] },
        ]),
        { provide: DEMO_CHANNEL_FACTORY, useValue: () => channel as unknown as BroadcastChannel },
        { provide: DEMO_PATHNAME, useValue: () => pathname },
        { provide: AuthService, useValue: { role } },
        {
          provide: DEMO_TIMING,
          useValue: { typingMinMs: 0, typingMaxMs: 0, pollMs: 5, timeoutMs: 60, flashMs: 5 },
        },
      ],
    });
    router = TestBed.inject(Router);
    service = TestBed.inject(DemoDriverService);
    service.start();
  }

  function runMessage(
    runId: string,
    window: DemoTabRole,
    ops: readonly DemoOp[] = [{ op: 'navigate', url: '/x' }],
  ): DemoRunMessage {
    return { type: 'demo-run', runId, key: `step.${runId}`, window, ops };
  }

  function setVisibility(value: DocumentVisibilityState): void {
    visibility = value;
    document.dispatchEvent(new Event('visibilitychange'));
  }

  function results(): Record<string, unknown>[] {
    return channel.sent('demo-run-result');
  }

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 40));

  afterEach(() => {
    localStorage.removeItem(DEMO_ACTIVE_TAB_KEY);
    localStorage.removeItem(DEMO_KEY_STORAGE_KEY);
    localStorage.removeItem(DEMO_RUN_CLAIMS_KEY);
  });

  describe('Activation', () => {
    it('should stay inactive without the demo key', async () => {
      // Arrange
      setup({ key: false });

      // Act
      channel.emit({ type: 'demo-ping' });
      channel.emit(runMessage('r1', 'tienda'));
      await settle();

      // Assert
      expect(channel.postMessage).not.toHaveBeenCalled();
      expect(router.url).not.toBe('/x');
    });

    it('should activate as soon as the key is stored, without reloading', async () => {
      // Arrange
      setup({ key: false });
      channel.emit({ type: 'demo-ping' });
      expect(channel.postMessage).not.toHaveBeenCalled();

      // Act
      localStorage.setItem(DEMO_KEY_STORAGE_KEY, 'demo-local');
      channel.emit({ type: 'demo-ping' });

      // Assert
      expect(channel.sent('demo-presence').length).toBe(1);
    });

    it('should ignore everything on the console route', async () => {
      // Arrange
      setup();
      channel.postMessage.calls.reset();
      pathname = '/demo';

      // Act
      channel.emit({ type: 'demo-ping' });
      channel.emit(runMessage('r1', 'tienda'));
      await settle();

      // Assert
      expect(channel.postMessage).not.toHaveBeenCalled();
    });

    it('should ignore the restored message and unknown payloads', async () => {
      // Arrange
      setup();
      channel.postMessage.calls.reset();

      // Act
      channel.emit({ type: 'restored', name: 'paso-2' });
      channel.emit('texto');
      channel.emit(null);
      channel.emit({ type: 'demo-run', runId: 5 });
      await settle();

      // Assert
      expect(channel.postMessage).not.toHaveBeenCalled();
    });

    it('should announce presence at start and answer pings with role and visibility', () => {
      // Arrange
      setup({ role: 'CLIENTE' });

      // Act
      channel.emit({ type: 'demo-ping' });

      // Assert
      const presence = channel.sent('demo-presence');
      expect(presence.length).toBe(2);
      expect(presence[1]).toEqual(
        jasmine.objectContaining({ visible: true, state: 'cliente' }),
      );
    });

    it('should announce a guest tab and a hidden tab accordingly', () => {
      // Arrange
      setup({ role: null });
      visibility = 'hidden';

      // Act
      channel.emit({ type: 'demo-ping' });

      // Assert
      expect(channel.sent('demo-presence').pop()).toEqual(
        jasmine.objectContaining({ visible: false, state: 'guest' }),
      );
    });

    it('should announce again when the visibility changes', () => {
      // Arrange
      setup();
      const before = channel.sent('demo-presence').length;

      // Act
      setVisibility('hidden');

      // Assert
      expect(channel.sent('demo-presence').length).toBe(before + 1);
    });

    it('should withdraw visible presence on pagehide and announce again on pageshow', () => {
      setup();
      window.dispatchEvent(new Event('focus'));
      const tabId = localStorage.getItem(DEMO_ACTIVE_TAB_KEY);

      window.dispatchEvent(new Event('pagehide'));
      expect(visibility).toBe('visible');
      expect(localStorage.getItem(DEMO_ACTIVE_TAB_KEY)).toBeNull();
      expect(channel.sent('demo-presence').pop()).toEqual(jasmine.objectContaining({ tabId, visible: false }));

      window.dispatchEvent(new Event('pageshow'));
      expect(channel.sent('demo-presence').pop()).toEqual(jasmine.objectContaining({ tabId, visible: true }));
    });
  });

  describe('Tab and role selection', () => {
    it('should execute a run on the visible tab whose session matches and report ok', async () => {
      // Arrange
      setup({ role: 'ADMIN_NEGOCIO' });

      // Act
      channel.emit(runMessage('r1', 'tienda'));
      await settle();

      // Assert
      expect(router.url).toBe('/x');
      expect(results()).toEqual([{ type: 'demo-run-result', runId: 'r1', status: 'ok' }]);
    });

    it('should answer wrong-tab without executing when the visible tab has another role', async () => {
      // Arrange
      setup({ role: 'CLIENTE' });

      // Act
      channel.emit(runMessage('r1', 'tienda'));
      await settle();

      // Assert
      expect(router.url).not.toBe('/x');
      expect(results()).toEqual([
        { type: 'demo-run-result', runId: 'r1', status: 'wrong-tab', needs: 'tienda', actual: 'cliente' },
      ]);
    });

    it('should map the admin role to the admin window', async () => {
      // Arrange
      setup({ role: 'ADMIN_SISTEMA' });

      // Act
      channel.emit(runMessage('r1', 'admin'));
      await settle();

      // Assert
      expect(results()[0]['status']).toBe('ok');
    });

    it('should stay silent in a hidden tab and execute the pending run when it becomes visible', async () => {
      // Arrange
      setup({ role: 'ADMIN_NEGOCIO' });
      visibility = 'hidden';

      // Act
      channel.emit(runMessage('r1', 'tienda'));
      await settle();

      // Assert
      expect(results()).toEqual([]);
      expect(router.url).not.toBe('/x');

      // Act
      setVisibility('visible');
      await settle();

      // Assert
      expect(router.url).toBe('/x');
      expect(results()).toEqual([{ type: 'demo-run-result', runId: 'r1', status: 'ok' }]);
    });

    it('should keep a wrong-tab run pending and execute it when a matching session is visible', async () => {
      // Arrange
      setup({ role: 'CLIENTE' });
      channel.emit(runMessage('r1', 'tienda'));
      await settle();
      expect(results()[0]['status']).toBe('wrong-tab');

      // Act: the presenter switches to the store tab (modelled as a role change plus visibility event)
      role.set('ADMIN_NEGOCIO');
      setVisibility('hidden');
      setVisibility('visible');
      await settle();

      // Assert
      expect(router.url).toBe('/x');
      expect(results().pop()).toEqual({ type: 'demo-run-result', runId: 'r1', status: 'ok' });
    });

    it('should ask again for the right tab each time a wrong tab becomes visible', async () => {
      // Arrange
      setup({ role: 'CLIENTE' });
      channel.emit(runMessage('r1', 'tienda'));
      await settle();

      // Act
      setVisibility('hidden');
      setVisibility('visible');
      await settle();

      // Assert
      expect(results().filter((r) => r['status'] === 'wrong-tab').length).toBe(2);
    });

    it('should execute a pending login run after the visible tab signs out and navigates', async () => {
      // Arrange
      setup({ role: 'ADMIN_NEGOCIO' });
      channel.emit(runMessage('r1', 'admin', [{ op: 'navigate', url: '/login' }]));
      await settle();
      expect(results()[0]['status']).toBe('wrong-tab');

      // Act: the presenter presses "Salir", which clears the session and navigates
      role.set(null);
      await router.navigateByUrl('/x');
      await settle();

      // Assert
      expect(router.url).toBe('/login');
      expect(results().pop()).toEqual({ type: 'demo-run-result', runId: 'r1', status: 'ok' });
    });

    it('should run login actions only on a signed-out tab', async () => {
      // Arrange
      setup({ role: null });

      // Act
      channel.emit(runMessage('r1', 'tienda', [{ op: 'navigate', url: '/login' }]));
      await settle();

      // Assert
      expect(router.url).toBe('/login');
      expect(results()).toEqual([{ type: 'demo-run-result', runId: 'r1', status: 'ok' }]);
    });

    it('should let only one visible signed-out tab claim and execute the same login run', async () => {
      // Arrange
      setup({ role: null });
      const secondChannel = new FakeChannel();
      const second = Injector.create({
        parent: TestBed.inject(Injector),
        providers: [
          DemoDriverService,
          { provide: DEMO_CHANNEL_FACTORY, useValue: () => secondChannel as unknown as BroadcastChannel },
        ],
      });
      second.get(DemoDriverService).start();
      const navigate = spyOn(router, 'navigateByUrl').and.callThrough();
      const login = runMessage('r1', 'tienda', [{ op: 'navigate', url: '/login' }]);

      try {
        // Act: both tabs receive the run before any channel claim is delivered to the other.
        channel.emit(login);
        secondChannel.emit(login);
        await settle();

        // Assert
        const claims = [...channel.sent('demo-run-claim'), ...secondChannel.sent('demo-run-claim')];
        expect(claims).toEqual([{ type: 'demo-run-claim', runId: 'r1' }]);
        expect(navigate).toHaveBeenCalledOnceWith('/login');
        expect([...results(), ...secondChannel.sent('demo-run-result')]).toEqual([
          { type: 'demo-run-result', runId: 'r1', status: 'ok' },
        ]);
      } finally {
        second.destroy();
      }
    });

    it('should let the last active guest claim even when the console has focus and another visible guest receives the run first', async () => {
      setup({ role: null });
      spyOn(document, 'hasFocus').and.returnValue(false);
      window.dispatchEvent(new Event('focus'));
      const otherChannel = new FakeChannel();
      const other = Injector.create({
        parent: TestBed.inject(Injector),
        providers: [
          DemoDriverService,
          { provide: DEMO_CHANNEL_FACTORY, useValue: () => otherChannel as unknown as BroadcastChannel },
        ],
      });
      other.get(DemoDriverService).start();
      const login = runMessage('r1', 'tienda', [{ op: 'navigate', url: '/login' }]);

      try {
        otherChannel.emit(login);
        channel.emit(login);
        await settle();

        expect(otherChannel.sent('demo-run-claim')).toEqual([]);
        expect(results()).toEqual([{ type: 'demo-run-result', runId: 'r1', status: 'ok' }]);
      } finally {
        other.destroy();
      }
    });

    it('should refuse a login action on a signed-in tab', async () => {
      // Arrange
      setup({ role: 'ADMIN_NEGOCIO' });

      // Act
      channel.emit(runMessage('r1', 'tienda', [{ op: 'navigate', url: '/login' }]));
      await settle();

      // Assert
      expect(results()).toEqual([
        { type: 'demo-run-result', runId: 'r1', status: 'wrong-tab', needs: 'guest', actual: 'tienda' },
      ]);
    });

    for (const testid of ['login-identifier-input', 'affiliation-ruc-input']) {
      it(`should fill ${testid} after sign-out without navigating again`, async () => {
        setup();
        const navigate = spyOn(router, 'navigateByUrl').and.callThrough();
        const input = document.createElement('input');
        input.dataset['testid'] = testid;
        document.body.appendChild(input);

        try {
          channel.emit(runMessage('r1', 'tienda', [{ op: 'fill', testid, value: 'prueba' }]));
          await settle();
          expect(results().pop()).toEqual(
            { type: 'demo-run-result', runId: 'r1', status: 'wrong-tab', needs: 'guest', actual: 'tienda' },
          );
          expect(input.value).toBe('');

          role.set(null);
          setVisibility('visible');
          await new Promise<void>((resolve) => setTimeout(resolve, 90));
          expect(results().pop()).toEqual({ type: 'demo-run-result', runId: 'r1', status: 'ok' });
          expect(input.value).toBe('prueba');
          expect(navigate).not.toHaveBeenCalled();
        } finally {
          input.remove();
        }
      });
    }
  });

  describe('Results, cancellation and expiry', () => {
    it('should report an error with the failing field label', async () => {
      // Arrange
      setup();

      // Act
      channel.emit(
        runMessage('r1', 'tienda', [{ op: 'fill', testid: 'no-existe', value: 'x', field: 'DNI / CE' }]),
      );
      await new Promise<void>((resolve) => setTimeout(resolve, 120));

      // Assert
      const result = results()[0];
      expect(result['status']).toBe('error');
      expect(result['field']).toBe('DNI / CE');
      expect(String(result['detail'])).toContain('no-existe');
    });

    it('should not execute a run that another tab already completed', async () => {
      // Arrange
      setup();
      visibility = 'hidden';
      channel.emit(runMessage('r1', 'tienda'));

      // Act
      channel.emit({ type: 'demo-run-result', runId: 'r1', status: 'ok' });
      setVisibility('visible');
      await settle();

      // Assert
      expect(router.url).not.toBe('/x');
      expect(results()).toEqual([]);
    });

    it('should drop a pending login run as soon as another tab claims it', async () => {
      // Arrange
      setup({ role: null });
      visibility = 'hidden';
      channel.emit(runMessage('r1', 'tienda', [{ op: 'navigate', url: '/login' }]));

      // Act
      channel.emit({ type: 'demo-run-claim', runId: 'r1' });
      setVisibility('visible');
      await settle();

      // Assert
      expect(router.url).not.toBe('/login');
      expect(results()).toEqual([]);
    });

    it('should keep the run pending when another tab only answered wrong-tab', async () => {
      // Arrange
      setup();
      visibility = 'hidden';
      channel.emit(runMessage('r1', 'tienda'));
      channel.emit({ type: 'demo-run-result', runId: 'r1', status: 'wrong-tab', needs: 'tienda', actual: 'cliente' });

      // Act
      setVisibility('visible');
      await settle();

      // Assert
      expect(router.url).toBe('/x');
    });

    it('should drop a pending run on demo-cancel', async () => {
      // Arrange
      setup();
      visibility = 'hidden';
      channel.emit(runMessage('r1', 'tienda'));

      // Act
      channel.emit({ type: 'demo-cancel', runId: 'r1' });
      setVisibility('visible');
      await settle();

      // Assert
      expect(router.url).not.toBe('/x');
    });

    it('should replace a pending run with a newer one', async () => {
      // Arrange
      setup();
      visibility = 'hidden';
      channel.emit(runMessage('r1', 'tienda', [{ op: 'navigate', url: '/login' }]));
      channel.emit(runMessage('r2', 'tienda'));

      // Act
      setVisibility('visible');
      await settle();

      // Assert
      expect(results()).toEqual([{ type: 'demo-run-result', runId: 'r2', status: 'ok' }]);
      expect(router.url).toBe('/x');
    });

    it('should forget a pending run after the expiry time', async () => {
      // Arrange
      setup();
      visibility = 'hidden';
      channel.emit(runMessage('r1', 'tienda'));
      const now = Date.now();
      spyOn(Date, 'now').and.returnValue(now + DEMO_PENDING_TTL_MS + 1000);

      // Act
      setVisibility('visible');
      await settle();

      // Assert
      expect(router.url).not.toBe('/x');
      expect(results()).toEqual([]);
    });

    it('should stop listening and close the channel on destroy', () => {
      // Arrange
      setup();

      // Act
      TestBed.resetTestingModule();

      // Assert
      expect(channel.close).toHaveBeenCalled();
    });
  });
});
