/**
 * Unit test suite for DemoConsolePageComponent (/demo): action-by-action navigation, persistence,
 * auto restore points on step entry, autofill dispatch and status, confirmed restore actions,
 * step rendering, glossary and the full-script view.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DemoOp } from '../../core/demo/demo-protocol';
import { DEMO_KEY_STORAGE_KEY, DemoStatus } from './demo-api.service';
import {
  DEMO_ACTION_STORAGE_KEY,
  DEMO_AUTOMATION_MAP,
  DEMO_GLOSSARY_TERMS,
  DEMO_STEP_STORAGE_KEY,
  DEMO_STEPS,
  DemoConsolePageComponent,
} from './demo-console-page.component';
import { DEMO_SCRIPT } from './demo-script';
import { DemoStep, DemoTerm } from './demo-script.model';
import { DEMO_CHANNEL_FACTORY, DemoSyncService } from './demo-sync.service';

const STEPS: readonly DemoStep[] = [
  {
    id: 'preparacion',
    section: 'Antes de empezar',
    title: 'Preparar la demo',
    window: 'preparacion',
    actions: [
      { id: 'servidor', do: 'Despertar el servidor' },
      { id: 'ventanas', do: 'Abrir las ventanas' },
    ],
    show: ['Servidor listo'],
    say: 'Todo listo.',
    minutes: 2,
  },
  {
    id: 'login-tienda',
    section: 'Inicio',
    title: 'Entrar como la bodega',
    window: 'tienda',
    route: '/login',
    login: { profile: 'Admin Negocio', user: 'admin@donjose.pe', password: 'Secreta2026!' },
    actions: [
      {
        id: 'perfiles',
        do: 'Se abre el login',
        say: 'Hay tres perfiles.',
        show: ['Perfiles: Tienda · Cliente · Admin.'],
      },
      {
        id: 'credenciales',
        do: 'Se cargan las credenciales',
        fields: [
          { label: 'Usuario', value: 'admin@donjose.pe' },
          { label: 'Contraseña', value: 'Secreta2026!' },
        ],
        press: 'Iniciar sesión',
        say: 'Entro como la bodega.',
      },
    ],
    show: ['Fecha 10/11/2026'],
    say: 'Credi digitaliza el cuaderno.',
    terms: ['Exigible hoy', 'Imputación'],
    ifAsked: [{ q: '¿Es real?', a: 'Es una demo con datos de prueba' }],
    covers: ['Prueba 1', 'Verificación a'],
    optional: true,
    mutates: true,
    minutes: 1,
  },
  {
    id: 'cobranza',
    section: 'Inicio',
    title: 'Cobrar una cuota',
    window: 'tienda',
    actions: [{ id: 'abrir', do: 'Abrir cobranza', fields: [{ label: 'Cliente', value: 'María' }] }],
    show: ['S/ 120.00'],
    say: 'Cobro en línea.',
    minutes: 3,
  },
  {
    id: 'cliente',
    section: 'Cliente',
    title: 'Ver mi cuenta',
    window: 'cliente',
    actions: [{ id: 'abrir', do: 'Abrir cuenta' }],
    show: ['Saldo'],
    say: 'El cliente ve su saldo.',
    minutes: 2,
  },
];

const AUTOMATION: Readonly<Record<string, readonly DemoOp[]>> = {
  'login-tienda.perfiles': [{ op: 'navigate', url: '/login' }],
  'login-tienda.credenciales': [
    { op: 'fill', testid: 'login-identifier-input', value: 'admin@donjose.pe', field: 'Usuario' },
    { op: 'fill', testid: 'login-password-input', value: 'Secreta2026!', field: 'Contraseña' },
  ],
  'cobranza.abrir': [{ op: 'navigate', url: '/store/collections' }],
  'cliente.abrir': [{ op: 'navigate', url: '/client/account' }],
};

const GLOSSARY: readonly DemoTerm[] = [
  { term: 'Exigible hoy', definition: 'Lo que el cliente ya debe pagar a la fecha.', example: 'María: S/ 143.19' },
  { term: 'Imputación', definition: 'Orden en que se aplica un pago: mora, interés y capital.' },
];

function statusBody(checkpointNames: string[] = []): DemoStatus {
  return {
    enabled: true,
    systemDate: '2026-11-10',
    systemDateTime: '2026-11-10T09:05:00',
    checkpoints: checkpointNames.map((name) => ({
      name,
      step: Number(name.split('-')[1]),
      createdAt: '2026-12-02T10:00:00Z',
    })),
    counts: { clients: 5, purchases: 3, payments: 2 },
  };
}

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

describe('DemoConsolePageComponent', () => {
  let fixture: ComponentFixture<DemoConsolePageComponent>;
  let httpMock: HttpTestingController;
  let syncSpy: jasmine.SpyObj<DemoSyncService>;
  let channel: FakeChannel;

  interface SetupOptions {
    key?: boolean;
    storedStep?: number;
    storedAction?: number;
    checkpoints?: string[];
    steps?: readonly DemoStep[];
    healthOk?: boolean;
    healthOperationalDate?: string;
    statusError?: { status: number; body: object };
  }

  function clearStorage(): void {
    localStorage.removeItem(DEMO_KEY_STORAGE_KEY);
    localStorage.removeItem(DEMO_STEP_STORAGE_KEY);
    localStorage.removeItem(DEMO_ACTION_STORAGE_KEY);
  }

  function setup(options: SetupOptions = {}): void {
    clearStorage();
    if (options.key) {
      localStorage.setItem(DEMO_KEY_STORAGE_KEY, 'clave-demo');
    }
    if (options.storedStep !== undefined) {
      localStorage.setItem(DEMO_STEP_STORAGE_KEY, String(options.storedStep));
    }
    if (options.storedAction !== undefined) {
      localStorage.setItem(DEMO_ACTION_STORAGE_KEY, String(options.storedAction));
    }
    channel = new FakeChannel();
    syncSpy = jasmine.createSpyObj<DemoSyncService>('DemoSyncService', ['notifyRestored', 'listen']);
    TestBed.configureTestingModule({
      imports: [DemoConsolePageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DemoSyncService, useValue: syncSpy },
        { provide: DEMO_CHANNEL_FACTORY, useValue: () => channel as unknown as BroadcastChannel },
        { provide: DEMO_STEPS, useValue: options.steps ?? STEPS },
        { provide: DEMO_AUTOMATION_MAP, useValue: AUTOMATION },
        { provide: DEMO_GLOSSARY_TERMS, useValue: GLOSSARY },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DemoConsolePageComponent);
    fixture.detectChanges();

    const health = httpMock.expectOne('/api/health');
    if (options.healthOk === false) {
      health.flush('down', { status: 503, statusText: 'Service Unavailable' });
    } else {
      health.flush(
        options.healthOperationalDate
          ? { status: 'UP', operationalDate: options.healthOperationalDate }
          : { status: 'UP' },
      );
    }
    if (options.key) {
      const statusReq = httpMock.expectOne('/api/demo/status');
      if (options.statusError) {
        statusReq.flush(options.statusError.body, {
          status: options.statusError.status,
          statusText: 'Error',
        });
      } else {
        statusReq.flush(statusBody(options.checkpoints));
      }
    }
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function q<T extends HTMLElement = HTMLElement>(testId: string): T | null {
    return el().querySelector<T>(`[data-testid="${testId}"]`);
  }

  function text(testId: string): string {
    return (q(testId)?.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  function click(testId: string): void {
    const target = q(testId);
    expect(target).withContext(testId).not.toBeNull();
    target?.click();
    fixture.detectChanges();
  }

  function next(times = 1): void {
    for (let i = 0; i < times; i++) {
      click('demo-next-btn');
    }
  }

  function pressKey(key: string, code = key, target: EventTarget = document): void {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  function receive(message: Record<string, unknown>): void {
    channel.emit(message);
    fixture.detectChanges();
  }

  function lastRun(): Record<string, unknown> {
    const runs = channel.sent('demo-run');
    return runs[runs.length - 1];
  }

  function expectCheckpointPut(index: number) {
    return httpMock.expectOne(
      (r) =>
        r.method === 'PUT' &&
        r.url === `/api/demo/checkpoints/paso-${index}` &&
        r.params.get('step') === String(index),
    );
  }

  function checkpointBody(index: number) {
    return { name: `paso-${index}`, step: index, createdAt: '2026-12-02T10:00:00Z' };
  }

  afterEach(() => {
    httpMock.verify();
    clearStorage();
  });

  describe('Navigation', () => {
    it('should start on the first action of step 0', () => {
      // Arrange / Act
      setup();

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 0 de 3');
      expect(text('demo-step-title')).toBe('Preparar la demo');
      expect(text('demo-step-window')).toBe('Preparación');
      expect(q('demo-action-0')?.getAttribute('aria-current')).toBe('step');
      expect(q('demo-action-1')?.getAttribute('aria-current')).toBeNull();
    });

    it('should advance action by action and then to the next step first action', () => {
      // Arrange
      setup();

      // Act
      next();

      // Assert: still step 0, pointer on the second action, first one done
      expect(text('demo-step-counter')).toBe('Paso 0 de 3');
      expect(q('demo-action-1')?.getAttribute('aria-current')).toBe('step');
      expect(q('demo-action-0')?.className).toContain('opacity-50');

      // Act
      next();

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 1 de 3');
      expect(q('demo-action-0')?.getAttribute('aria-current')).toBe('step');

      // Act
      next(2);

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 2 de 3');
    });

    it('should move back action by action and across steps without running automation', () => {
      // Arrange
      setup({ storedStep: 2, storedAction: 0 });

      // Act
      click('demo-prev-btn');

      // Assert: last action of the previous step
      expect(text('demo-step-counter')).toBe('Paso 1 de 3');
      expect(q('demo-action-1')?.getAttribute('aria-current')).toBe('step');

      // Act
      click('demo-prev-btn');

      // Assert
      expect(q('demo-action-0')?.getAttribute('aria-current')).toBe('step');
      expect(channel.sent('demo-run')).toEqual([]);
    });

    it('should disable previous at the very start and next at the very end', () => {
      // Arrange
      setup();
      expect(q<HTMLButtonElement>('demo-prev-btn')?.disabled).toBeTrue();

      // Act
      next(2 + 2 + 1 + 1);

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 3 de 3');
      expect(q<HTMLButtonElement>('demo-next-btn')?.disabled).toBeTrue();
      expect(q<HTMLButtonElement>('demo-prev-btn')?.disabled).toBeFalse();
    });

    it('should navigate with ArrowRight, Space and PageDown, and back with ArrowLeft and PageUp', () => {
      // Arrange
      setup();

      // Act / Assert
      pressKey('ArrowRight');
      expect(q('demo-action-1')?.getAttribute('aria-current')).toBe('step');
      pressKey(' ', 'Space');
      expect(text('demo-step-counter')).toBe('Paso 1 de 3');
      pressKey('PageDown');
      expect(q('demo-action-1')?.getAttribute('aria-current')).toBe('step');
      pressKey('ArrowLeft');
      expect(q('demo-action-0')?.getAttribute('aria-current')).toBe('step');
      pressKey('PageUp');
      expect(text('demo-step-counter')).toBe('Paso 0 de 3');
      expect(q('demo-action-1')?.getAttribute('aria-current')).toBe('step');
    });

    it('should prevent the default scroll of PageDown and PageUp', () => {
      // Arrange
      setup();
      const down = new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true });

      // Act
      document.dispatchEvent(down);

      // Assert
      expect(down.defaultPrevented).toBeTrue();
    });

    it('should ignore navigation keys while an input has focus', () => {
      // Arrange
      setup();
      const input = document.createElement('input');
      document.body.appendChild(input);
      input.focus();

      // Act
      pressKey('ArrowRight', 'ArrowRight', input);
      pressKey(' ', 'Space', input);
      pressKey('PageDown', 'PageDown', input);

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 0 de 3');
      expect(q('demo-action-0')?.getAttribute('aria-current')).toBe('step');
      input.remove();
    });

    it('should not navigate while typing in the glossary search', () => {
      // Arrange
      setup();
      click('demo-tab-glossary');
      const search = q<HTMLInputElement>('demo-glossary-search');

      // Act
      pressKey('ArrowRight', 'ArrowRight', search as HTMLElement);

      // Assert
      click('demo-track-main');
      expect(q('demo-action-0')?.getAttribute('aria-current')).toBe('step');
    });

    it('should keep listOpen false by default, group steps by section and close on jump', () => {
      // Arrange
      setup();

      // Assert: step list drawer starts closed on both desktop and mobile
      expect(q('demo-list-panel')).toBeNull();

      // Act
      click('demo-list-btn');

      // Assert
      expect(q('demo-list-panel')).not.toBeNull();
      expect(el().querySelectorAll('[data-testid="demo-list-panel"] ol > li > p').length).toBe(3);

      // Act
      click('demo-list-item-3');

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 3 de 3');
      expect(q('demo-action-0')?.getAttribute('aria-current')).toBe('step');
      expect(q('demo-list-panel')).toBeNull();
    });

    it('should move the pointer when an action is clicked, without automation', () => {
      // Arrange
      setup({ storedStep: 1 });

      // Act
      click('demo-action-1');

      // Assert
      expect(q('demo-action-1')?.getAttribute('aria-current')).toBe('step');
      expect(channel.sent('demo-run')).toEqual([]);
    });

    it('should show optional badge, done marks and restore point marker in the step list', () => {
      // Arrange
      setup({ key: true, checkpoints: ['paso-2'], storedStep: 2 });
      click('demo-list-btn');

      // Assert
      expect(q('demo-list-item-1')?.textContent).toContain('Opcional');
      expect(q('demo-list-item-0')?.textContent).toContain('✓');
      expect(q('demo-list-item-2')?.getAttribute('aria-current')).toBe('step');
      expect(q('demo-list-saved-2')).not.toBeNull();
      expect(q('demo-list-saved-1')).toBeNull();
    });

    it('should persist step and action and restore them on reload', () => {
      // Arrange
      setup();

      // Act
      next(3);

      // Assert
      expect(localStorage.getItem(DEMO_STEP_STORAGE_KEY)).toBe('1');
      expect(localStorage.getItem(DEMO_ACTION_STORAGE_KEY)).toBe('1');
      fixture.destroy();

      // Act: a new console reads the stored position
      fixture = TestBed.createComponent(DemoConsolePageComponent);
      fixture.detectChanges();
      httpMock.expectOne('/api/health').flush({ status: 'UP' });
      fixture.detectChanges();

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 1 de 3');
      expect(q('demo-action-1')?.getAttribute('aria-current')).toBe('step');
    });

    it('should clamp out-of-range stored positions', () => {
      // Arrange / Act
      setup({ storedStep: 99, storedAction: 99 });

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 3 de 3');
      expect(q('demo-action-0')?.getAttribute('aria-current')).toBe('step');
    });
  });

  describe('Auto restore points', () => {
    it('should PUT checkpoint paso-N with the key only when entering a new step', () => {
      // Arrange
      setup({ key: true });

      // Act: moving between actions of step 0 saves nothing
      next();
      httpMock.expectNone((r) => r.method === 'PUT');

      // Act: entering step 1
      next();
      const req = expectCheckpointPut(1);

      // Assert
      expect(req.request.headers.get('X-Demo-Key')).toBe('clave-demo');
      req.flush(checkpointBody(1));
      fixture.detectChanges();
      expect(text('demo-toast')).toBe('Punto guardado ✓');

      // Act: moving to the next action of step 1 saves nothing
      next();
      httpMock.expectNone((r) => r.method === 'PUT');
    });

    it('should save the target checkpoint when jumping to a higher step', () => {
      // Arrange
      setup({ key: true });

      // Act
      click('demo-list-btn');
      click('demo-list-item-3');

      // Assert
      expectCheckpointPut(3).flush(checkpointBody(3));
    });

    it('should not save a checkpoint when moving backward', () => {
      // Arrange
      setup({ key: true, storedStep: 2 });

      // Act
      click('demo-prev-btn');
      click('demo-prev-btn');
      click('demo-list-btn');
      click('demo-list-item-0');

      // Assert: afterEach httpMock.verify() fails on any unexpected PUT
      expect(text('demo-step-counter')).toBe('Paso 0 de 3');
    });

    it('should not call the API when advancing without a key', () => {
      // Arrange
      setup();

      // Act
      next(2);

      // Assert: afterEach httpMock.verify() fails on any unexpected request
      expect(text('demo-step-counter')).toBe('Paso 1 de 3');
    });

    it('should show a warning toast when saving fails and keep navigating', () => {
      // Arrange
      setup({ key: true });
      next();

      // Act
      next();
      expectCheckpointPut(1).flush(
        { errorCode: 'DEMO_KEY_THROTTLED', message: 'x' },
        { status: 429, statusText: 'Too Many Requests' },
      );
      fixture.detectChanges();

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 1 de 3');
      expect(text('demo-toast')).toContain('No se guardó el punto del paso 1');
    });
  });

  describe('Autofill (Manual-first)', () => {
    it('should NOT send demo-run automatically when advancing steps or actions', () => {
      // Arrange
      setup();

      // Act: advance through step 0 and into step 1 automated actions
      next(3);

      // Assert: advancing never fires demo-run automatically
      expect(text('demo-step-counter')).toBe('Paso 1 de 3');
      expect(channel.sent('demo-run')).toEqual([]);
      expect(text('demo-autofill-status')).toBe('✎ Modo manual (respaldo disponible)');
    });

    it('should open the step route in the visible tab only when "Abrir vista en pestaña" is clicked', () => {
      // Arrange
      setup({ storedStep: 1, storedAction: 0 });
      expect(channel.sent('demo-run')).toEqual([]);

      // Act
      click('demo-open-view-btn');

      // Assert
      expect(channel.sent('demo-run').length).toBe(1);
      expect(lastRun()).toEqual(
        jasmine.objectContaining({
          key: 'login-tienda.open-view',
          window: 'tienda',
          ops: [{ op: 'navigate', url: '/login' }],
        }),
      );
    });

    it('should show manual state for actions without automation and disable backup autofill', () => {
      // Arrange
      setup({ storedStep: 0, storedAction: 0 });

      // Assert
      expect(text('demo-autofill-status')).toBe('✎ Acción manual');
      expect(q<HTMLButtonElement>('demo-autofill-btn')?.disabled).toBeTrue();
    });

    it('should run the current action only when "Auto-llenar (respaldo)" is clicked', () => {
      // Arrange
      setup({ storedStep: 1, storedAction: 1 });
      expect(q<HTMLButtonElement>('demo-autofill-btn')?.disabled).toBeFalse();
      expect(text('demo-autofill-status')).toContain('Modo manual');

      // Act
      click('demo-autofill-btn');

      // Assert
      expect(channel.sent('demo-run').length).toBe(1);
      expect(lastRun()['key']).toBe('login-tienda.credenciales');
      expect(text('demo-autofill-status')).toContain('cargando');

      // Act: inline backup button also triggers it
      click('demo-autofill-backup-inline');

      // Assert
      expect(channel.sent('demo-run').length).toBe(2);
    });

    it('should show "datos cargados" when the app reports ok', () => {
      // Arrange
      setup({ storedStep: 1, storedAction: 1 });
      click('demo-autofill-btn');

      // Act
      receive({ type: 'demo-run-result', runId: lastRun()['runId'], status: 'ok' });

      // Assert
      expect(text('demo-autofill-status')).toBe('✓ datos cargados');
      expect(q('demo-autofill-status')?.getAttribute('data-autofill')).toBe('ok');
    });

    it('should ask to switch tab when the visible tab does not match', () => {
      // Arrange
      setup({ storedStep: 2, storedAction: 0 });
      click('demo-autofill-btn');

      // Act
      receive({
        type: 'demo-run-result',
        runId: lastRun()['runId'],
        status: 'wrong-tab',
        needs: 'tienda',
        actual: 'cliente',
      });

      // Assert
      expect(text('demo-autofill-status')).toBe('⏳ cambia a la pestaña Tienda');
    });

    it('should name the María tab for client steps', () => {
      // Arrange
      setup({ storedStep: 3, storedAction: 0 });
      click('demo-autofill-btn');

      // Act
      receive({
        type: 'demo-run-result',
        runId: lastRun()['runId'],
        status: 'wrong-tab',
        needs: 'cliente',
        actual: 'tienda',
      });

      // Assert
      expect(text('demo-autofill-status')).toBe('⏳ cambia a la pestaña María');
    });

    it('should list the fields to type by hand from the failing one onward', () => {
      // Arrange
      setup({ storedStep: 1, storedAction: 1 });
      click('demo-autofill-btn');

      // Act
      receive({
        type: 'demo-run-result',
        runId: lastRun()['runId'],
        status: 'error',
        field: 'Contraseña',
        detail: 'No apareció «login-password-input»',
      });

      // Assert
      expect(text('demo-autofill-status')).toContain('✗ llénalo a mano');
      const manual = text('demo-autofill-manual');
      expect(manual).toContain('Llénalo a mano: Contraseña → Secreta2026!');
      expect(manual).not.toContain('Usuario');
    });

    it('should list every field when the failure is not tied to one', () => {
      // Arrange
      setup({ storedStep: 1, storedAction: 1 });
      click('demo-autofill-btn');

      // Act
      receive({ type: 'demo-run-result', runId: lastRun()['runId'], status: 'error', detail: 'x' });

      // Assert
      expect(text('demo-autofill-manual')).toContain('Usuario → admin@donjose.pe');
      expect(text('demo-autofill-manual')).toContain('Contraseña → Secreta2026!');
    });

    it('should say there is no app when nothing is open', () => {
      // Arrange
      setup({ storedStep: 1, storedAction: 1 });
      jasmine.clock().install();
      try {
        click('demo-autofill-btn');

        // Act
        jasmine.clock().tick(3000);
        fixture.detectChanges();

        // Assert
        expect(q('demo-autofill-status')?.getAttribute('data-autofill')).toBe('no-app');
        expect(text('demo-autofill-manual')).toContain('Llénalo a mano: Usuario');
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('should show which app tab is visible and warn when it is the wrong one', () => {
      // Arrange
      setup({ storedStep: 2 });

      // Assert
      expect(text('demo-visible-tab')).toContain('Pestaña visible: ninguna');

      // Act
      receive({ type: 'demo-presence', tabId: 't1', visible: true, state: 'cliente', path: '/client/account' });

      // Assert
      expect(text('demo-visible-tab')).toBe('Pestaña visible: María · cambia a Tienda');

      // Act
      receive({ type: 'demo-presence', tabId: 't1', visible: false, state: 'cliente', path: '/client/account' });
      receive({ type: 'demo-presence', tabId: 't2', visible: true, state: 'tienda', path: '/store/clients' });

      // Assert
      expect(text('demo-visible-tab')).toBe('Pestaña visible: Tienda');
    });

    it('should point the manual payment refresh at María instead of the store tab', () => {
      const storedStep = DEMO_SCRIPT.findIndex((step) => step.id === 'paso-12');
      const storedAction = DEMO_SCRIPT[storedStep].actions.findIndex((action) => action.id === 'portal');
      setup({ steps: DEMO_SCRIPT, storedStep, storedAction });

      receive({ type: 'demo-presence', tabId: 'store', visible: true, state: 'tienda', path: '/store/collections' });
      expect(text('demo-step-window')).toBe('María');
      expect(text('demo-visible-tab')).toBe('Pestaña visible: Tienda · cambia a María');
      expect(channel.sent('demo-run')).toEqual([]);

      receive({ type: 'demo-presence', tabId: 'store', visible: false, state: 'tienda', path: '/store/collections' });
      receive({ type: 'demo-presence', tabId: 'customer', visible: true, state: 'cliente', path: '/client/account' });
      expect(text('demo-visible-tab')).toBe('Pestaña visible: María');
    });

    it('should accept a visible signed-out tab when an action sets requiresGuest', () => {
      const guestStep: DemoStep = {
        ...STEPS[1],
        actions: [{ id: 'enviar', do: 'Enviar solicitud', requiresGuest: true }],
      };
      setup({ steps: [STEPS[0], guestStep], storedStep: 1, storedAction: 0 });

      receive({ type: 'demo-presence', tabId: 'store', visible: true, state: 'guest', path: '/afiliar-tienda' });

      expect(text('demo-visible-tab')).toBe('Pestaña visible: Sin sesión');
      expect(text('demo-autofill-status')).toBe('✎ Acción manual');
    });

    it('should send a backup automated action to its tab override', () => {
      const clientStep = STEPS[3];
      const steps: readonly DemoStep[] = [STEPS[0], {
        ...clientStep,
        window: 'tienda',
        actions: [{ ...clientStep.actions[0], window: 'cliente' }],
      }];
      setup({ steps, storedStep: 1, storedAction: 0 });

      click('demo-autofill-btn');

      expect(lastRun()).toEqual(jasmine.objectContaining({ key: 'cliente.abrir', window: 'cliente' }));
    });

    it('should accept a signed-out tab on login screens and ask for one otherwise', () => {
      // Arrange: login-tienda.perfiles opens /login, which needs a tab without session
      setup({ storedStep: 1, storedAction: 0 });

      // Act
      receive({ type: 'demo-presence', tabId: 't1', visible: true, state: 'guest', path: '/login' });

      // Assert
      expect(text('demo-visible-tab')).toBe('Pestaña visible: Sin sesión');

      // Act
      receive({ type: 'demo-presence', tabId: 't1', visible: true, state: 'tienda', path: '/store/clients' });

      // Assert
      expect(text('demo-visible-tab')).toBe('Pestaña visible: Tienda · cambia a una pestaña sin sesión');
    });

    it('should call a signed-out tab "Sin sesión"', () => {
      // Arrange
      setup({ storedStep: 0 });

      // Act
      receive({ type: 'demo-presence', tabId: 't1', visible: true, state: 'guest', path: '/login' });

      // Assert
      expect(text('demo-visible-tab')).toBe('Pestaña visible: Sin sesión');
    });

    it('should render fields with 1-click Copy buttons and copy the field value', () => {
      // Arrange
      setup({ storedStep: 1, storedAction: 1 });
      const writeText = spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());

      // Assert
      expect(text('demo-field-0')).toContain('Usuario → admin@donjose.pe');
      expect(text('demo-field-1')).toContain('Contraseña → Secreta2026!');
      expect(text('demo-press')).toBe('Pulsa «Iniciar sesión»');

      // Act
      click('demo-copy-field-0');
      click('demo-copy-field-1');

      // Assert
      expect(writeText.calls.allArgs()).toEqual([['admin@donjose.pe'], ['Secreta2026!']]);
    });

    it('should not run anything for the preparation window', () => {
      // Arrange
      setup();

      // Act
      next();

      // Assert
      expect(channel.sent('demo-run')).toEqual([]);
      expect(q('demo-open-view-btn')).toBeNull();
    });
  });

  describe('Demo key', () => {
    it('should show "Clave inválida" and disable restore buttons on 403', () => {
      // Arrange / Act
      setup({
        key: true,
        statusError: {
          status: 403,
          body: { errorCode: 'DEMO_KEY_INVALID', message: 'x' },
        },
      });

      // Assert
      expect(text('demo-key-message')).toBe('Clave inválida');
      expect(q<HTMLButtonElement>('demo-reset-btn')?.disabled).toBeTrue();
      expect(q<HTMLButtonElement>('demo-repeat-btn')?.disabled).toBeTrue();
    });

    it('should show "Reinicio deshabilitado en el servidor" on 404 DEMO_DISABLED', () => {
      // Arrange
      setup();

      // Act
      click('demo-key-btn');
      const input = q<HTMLInputElement>('demo-key-input');
      if (input) {
        input.value = 'otra';
        input.dispatchEvent(new Event('input'));
      }
      click('demo-key-save');
      httpMock
        .expectOne('/api/demo/status')
        .flush({ errorCode: 'DEMO_DISABLED', message: 'x' }, { status: 404, statusText: 'Not Found' });
      fixture.detectChanges();

      // Assert
      expect(text('demo-key-message')).toBe('Reinicio deshabilitado en el servidor');
      expect(localStorage.getItem(DEMO_KEY_STORAGE_KEY)).toBe('otra');
    });

    it('should store a valid key, show the system date and time and enable restore buttons', () => {
      // Arrange
      setup();
      expect(q<HTMLButtonElement>('demo-reset-btn')?.disabled).toBeTrue();

      // Act
      click('demo-key-btn');
      const input = q<HTMLInputElement>('demo-key-input');
      if (input) {
        input.value = 'buena';
        input.dispatchEvent(new Event('input'));
      }
      click('demo-key-save');
      httpMock.expectOne('/api/demo/status').flush(statusBody());
      fixture.detectChanges();

      // Assert
      expect(text('demo-system-date')).toBe('10/11/2026');
      expect(text('demo-system-time')).toBe('· 09:05');
      expect(q<HTMLButtonElement>('demo-reset-btn')?.disabled).toBeFalse();
      expect(q('demo-key-message')).toBeNull();
    });
  });

  describe('Restore actions', () => {
    it('should keep "Repetir este paso" disabled when the step has no checkpoint', () => {
      // Arrange / Act
      setup({ key: true, storedStep: 2, checkpoints: ['paso-1'] });

      // Assert
      expect(q<HTMLButtonElement>('demo-repeat-btn')?.disabled).toBeTrue();
    });

    it('should require confirmation before restoring, then POST restore, notify tabs and rewind the step', () => {
      // Arrange
      setup({ key: true, storedStep: 1, storedAction: 1, checkpoints: ['paso-1', 'paso-2'] });

      // Act
      click('demo-repeat-btn');

      // Assert: dialog states exactly what happens and nothing was sent yet
      expect(text('demo-confirm-message')).toContain('paso-1');
      expect(text('demo-confirm-message')).toContain('Entrar como la bodega');
      httpMock.expectNone('/api/demo/checkpoints/paso-1/restore');

      // Act
      click('demo-confirm-accept');
      expect(q('demo-restoring')).not.toBeNull();
      const req = httpMock.expectOne('/api/demo/checkpoints/paso-1/restore');
      expect(req.request.method).toBe('POST');
      req.flush({
        restored: 'paso-1',
        removedCheckpoints: [],
        status: statusBody(['paso-1', 'paso-2']),
      });
      fixture.detectChanges();

      // Assert
      expect(syncSpy.notifyRestored).toHaveBeenCalledOnceWith('paso-1');
      expect(q('demo-restoring')).toBeNull();
      expect(text('demo-toast')).toBe(
        'Base restaurada. Si la app está en otro dispositivo, recárgala (F5).',
      );
      expect(q('demo-action-0')?.getAttribute('aria-current')).toBe('step');
    });

    it('should not restore when the confirmation is cancelled', () => {
      // Arrange
      setup({ key: true, storedStep: 2, checkpoints: ['paso-2'] });

      // Act
      click('demo-repeat-btn');
      click('demo-confirm-cancel');

      // Assert: afterEach httpMock.verify() fails on any request
      expect(syncSpy.notifyRestored).not.toHaveBeenCalled();
      expect(q('demo-confirm-accept')).toBeNull();
    });

    it('should show a warning and no sync notification when the restore fails', () => {
      // Arrange
      setup({ key: true, storedStep: 2, checkpoints: ['paso-2'] });
      click('demo-repeat-btn');
      click('demo-confirm-accept');

      // Act
      httpMock
        .expectOne('/api/demo/checkpoints/paso-2/restore')
        .flush(
          { errorCode: 'DEMO_CHECKPOINT_NOT_FOUND', message: 'x' },
          { status: 404, statusText: 'Not Found' },
        );
      httpMock.expectOne('/api/demo/status').flush(statusBody());
      fixture.detectChanges();

      // Assert
      expect(syncSpy.notifyRestored).not.toHaveBeenCalled();
      expect(q('demo-restoring')).toBeNull();
      expect(text('demo-toast')).toContain('Ese punto de restauración ya no existe');
    });

    it('should reset after confirmation, notify, go to step 1 and save checkpoint paso-1', () => {
      // Arrange
      setup({ key: true, storedStep: 3, checkpoints: ['paso-1', 'paso-2', 'paso-3'] });

      // Act
      click('demo-reset-btn');
      expect(text('demo-confirm-message')).toContain('datos originales');
      httpMock.expectNone('/api/demo/reset');
      click('demo-confirm-accept');
      const req = httpMock.expectOne('/api/demo/reset');
      expect(req.request.method).toBe('POST');
      req.flush({ restored: 'seed', removedCheckpoints: ['paso-1'], status: statusBody() });
      fixture.detectChanges();

      // Assert
      expect(syncSpy.notifyRestored).toHaveBeenCalledOnceWith('reset');
      expect(text('demo-step-counter')).toBe('Paso 1 de 3');
      expect(localStorage.getItem(DEMO_STEP_STORAGE_KEY)).toBe('1');
      expect(localStorage.getItem(DEMO_ACTION_STORAGE_KEY)).toBe('0');
      expectCheckpointPut(1).flush(checkpointBody(1));
      fixture.detectChanges();
      expect(text('demo-toast')).toContain('Base restaurada');
    });

    it('should stay on step 0 after reset without saving a checkpoint', () => {
      // Arrange
      setup({ key: true, storedStep: 0 });

      // Act
      click('demo-reset-btn');
      click('demo-confirm-accept');
      httpMock
        .expectOne('/api/demo/reset')
        .flush({ restored: 'seed', removedCheckpoints: [], status: statusBody() });
      fixture.detectChanges();

      // Assert: afterEach httpMock.verify() fails on any PUT
      expect(text('demo-step-counter')).toBe('Paso 0 de 3');
      expect(syncSpy.notifyRestored).toHaveBeenCalledOnceWith('reset');
    });
  });

  describe('Step rendering', () => {
    it('should render login box with copy buttons, route, and zero bottom clutter', () => {
      // Arrange
      setup({ storedStep: 1 });
      const writeText = spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());

      // Assert
      expect(text('demo-step-route')).toBe('/login');
      expect(text('demo-login-user')).toBe('admin@donjose.pe');
      expect(text('demo-login-password')).toBe('Secreta2026!');
      expect(q('demo-covers')).toBeNull();
      expect(q('demo-restore-hint')).toBeNull();
      expect(q('demo-glossary')).toBeNull();
      expect(el().querySelectorAll('[data-testid="demo-actions"] > li').length).toBe(2);

      // Act
      click('demo-copy-user');
      click('demo-copy-password');

      // Assert
      expect(writeText.calls.allArgs()).toEqual([['admin@donjose.pe'], ['Secreta2026!']]);
    });

    it('should show a single unified DI ESTO EN VOZ ALTA block without duplicate DECIR blocks', () => {
      // Arrange / Act
      setup({ storedStep: 1, storedAction: 0 });

      // Assert
      expect(text('demo-say')).toBe('“Credi digitaliza el cuaderno.”');
      expect(el().querySelectorAll('[data-testid="demo-say"]').length).toBe(1);
      expect(q('demo-action-say')).toBeNull();
      expect(text('demo-show')).toBe('Perfiles: Tienda · Cliente · Admin.');

      // Act: the second action has no figures of its own, so the step figures show
      click('demo-action-1');

      // Assert
      expect(text('demo-say')).toBe('“Credi digitaliza el cuaderno.”');
      expect(q('demo-action-say')).toBeNull();
      expect(text('demo-show')).toBe('Fecha 10/11/2026');
    });

    it('should toggle inline glossary definition when clicking a concept chip', () => {
      // Arrange
      setup({ storedStep: 1 });
      expect(q('demo-term-panel')).toBeNull();

      // Act: click first chip
      click('demo-term-chip-0');

      // Assert: inline panel shows definition and example
      expect(q('demo-term-panel')).not.toBeNull();
      expect(text('demo-term-panel')).toContain('Exigible hoy');
      expect(text('demo-term-panel')).toContain('Lo que el cliente ya debe pagar a la fecha.');
      expect(text('demo-term-panel')).toContain('Ej.: María: S/ 143.19');

      // Act: clicking same chip again closes panel
      click('demo-term-chip-0');
      expect(q('demo-term-panel')).toBeNull();
    });

    it('should show the installment figures and receipt only on their corresponding actions', () => {
      // Arrange
      const purchase = DEMO_SCRIPT.find((step) => step.id === 'paso-07')!;
      setup({ steps: [STEPS[0], purchase], storedStep: 1, storedAction: 0 });

      // Assert
      expect(q('demo-show')?.parentElement?.hidden).toBeTrue();

      // Act
      click(`demo-action-${purchase.actions.findIndex((action) => action.id === 'auditoria')}`);

      // Assert
      expect(text('demo-show')).toContain('3 cuotas del cronograma (Método francés)');
      expect(text('demo-show')).not.toContain('REC-9106');

      // Act
      click(`demo-action-${purchase.actions.findIndex((action) => action.id === 'registrar')}`);

      // Assert
      expect(text('demo-show')).toBe('Compra registrada · Ticket REC-9106');
    });

    it('should render Si preguntan as collapsible question and answer items', () => {
      // Arrange / Act
      setup({ storedStep: 1 });

      // Assert
      const item = q<HTMLDetailsElement>('demo-qa-0');
      expect(item?.tagName).toBe('DETAILS');
      expect(item?.querySelector('summary')?.textContent?.trim()).toBe('¿Es real?');
      expect(item?.textContent).toContain('Es una demo con datos de prueba');
      expect(item?.open).toBeFalse();
    });

    it('should show the action route and omit absent optional fields', () => {
      // Arrange / Act
      setup({ storedStep: 2 });

      // Assert
      expect(text('demo-step-title')).toBe('Cobrar una cuota');
      expect(text('demo-step-route')).toBe('/store/collections');
      expect(q('demo-step-login')).toBeNull();
      expect(q('demo-if-asked')).toBeNull();
      expect(q('demo-covers')).toBeNull();
      expect(q('demo-action-say')).toBeNull();
      expect(q('demo-terms-section')).toBeNull();
      expect(text('demo-show')).toBe('S/ 120.00');
    });

    it('should render a friendly message when the script is empty', () => {
      // Arrange / Act
      setup({ steps: [] });

      // Assert
      expect(q('demo-empty')).not.toBeNull();
      expect(q<HTMLButtonElement>('demo-next-btn')?.disabled).toBeTrue();
      expect(q<HTMLButtonElement>('demo-prev-btn')?.disabled).toBeTrue();
    });
  });

  describe('Glossary', () => {
    it('should live in its dedicated 3rd tab and filter terms ignoring accents', () => {
      // Arrange
      setup();
      expect(q('demo-glossary')).toBeNull();
      click('demo-tab-glossary');
      expect(q('demo-step-card')).toBeNull();
      expect(el().querySelectorAll('[data-testid="demo-glossary-results"] li').length).toBe(2);

      // Act
      const search = q<HTMLInputElement>('demo-glossary-search');
      if (search) {
        search.value = 'imputacion';
        search.dispatchEvent(new Event('input'));
      }
      fixture.detectChanges();

      // Assert
      const results = el().querySelectorAll('[data-testid="demo-glossary-results"] li');
      expect(results.length).toBe(1);
      expect(results[0].textContent).toContain('Imputación');

      // Act
      if (search) {
        search.value = 'mora';
        search.dispatchEvent(new Event('input'));
      }
      fixture.detectChanges();

      // Assert: matches the definition
      expect(text('demo-glossary-results')).toContain('Imputación');
    });

    it('should show the example and a message when nothing matches', () => {
      // Arrange
      setup();
      click('demo-tab-glossary');
      expect(text('demo-glossary-results')).toContain('Ej.: María: S/ 143.19');

      // Act
      const search = q<HTMLInputElement>('demo-glossary-search');
      if (search) {
        search.value = 'zzzz';
        search.dispatchEvent(new Event('input'));
      }
      fixture.detectChanges();

      // Assert
      expect(q('demo-glossary-empty')).not.toBeNull();
    });
  });

  describe('Full script view', () => {
    it('should list every step with actions, fields, say and questions, and print through window.print', () => {
      // Arrange
      setup();
      const printSpy = spyOn(window, 'print');

      // Act
      click('demo-view-toggle');

      // Assert
      expect(q('demo-step-card')).toBeNull();
      STEPS.forEach((step, i) => {
        expect(q(`demo-full-step-${i}`)?.textContent).toContain(step.title);
      });
      const login = text('demo-full-step-1');
      expect(login).toContain('Usuario → admin@donjose.pe');
      expect(login).toContain('Pulsa «Iniciar sesión»');
      expect(login).toContain('Credi digitaliza el cuaderno.');
      expect(login).toContain('¿Es real?');
      expect(login).toContain('Es una demo con datos de prueba');

      // Act
      click('demo-print-btn');

      // Assert
      expect(printSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('Server, tabs, dynamic dates and timer', () => {
    it('should show the ready pill after a healthy ping', () => {
      // Arrange / Act
      setup();

      // Assert
      expect(text('demo-server-pill')).toBe('Servidor listo');
      expect(q('demo-wake-btn')).toBeNull();
    });

    it('should show "Sin conexión" with a wake button that pings again', () => {
      // Arrange
      setup({ healthOk: false });
      expect(text('demo-server-pill')).toBe('Sin conexión');

      // Act
      click('demo-wake-btn');
      expect(text('demo-server-pill')).toBe('Despertando…');
      httpMock.expectOne('/api/health').flush({ status: 'UP' });
      fixture.detectChanges();

      // Assert
      expect(text('demo-server-pill')).toBe('Servidor listo');
    });

    it('should show the elapsed timer with 20:00 pacing and reset it on click', () => {
      // Arrange
      setup();

      // Act
      click('demo-timer');

      // Assert
      expect(text('demo-timer')).toBe('00:00 / 20:00');
      expect(q('demo-timer')?.className).toContain('bg-emerald-soft');
      expect(text('demo-timer-pace')).toBe('En ritmo');
    });

    it('should show the distinct pacing labels at their exact thresholds', () => {
      jasmine.clock().install();
      try {
        const start = 1000;
        const now = spyOn(Date, 'now').and.returnValue(start);
        setup({ storedStep: 1 });
        for (const [seconds, label] of [[1019, 'En ritmo'], [1020, 'Recta final'], [1169, 'Recta final'], [1170, 'Cierre']] as const) {
          now.and.returnValue(start + seconds * 1000);
          jasmine.clock().tick(1000);
          fixture.detectChanges();
          expect(text('demo-timer-pace')).withContext(String(seconds)).toBe(label);
        }
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('should close the step dialog with Escape and return focus to its trigger', () => {
      setup();
      const trigger = q<HTMLButtonElement>('demo-list-btn');
      trigger?.focus();
      click('demo-list-btn');
      expect(q<HTMLDialogElement>('demo-list-backdrop')?.open).toBeTrue();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      fixture.detectChanges();
      expect(q<HTMLDialogElement>('demo-list-backdrop')?.open).toBeFalse();
      expect(document.activeElement).toBe(trigger ?? null);
    });

    it('should show the professor card for the installment purchase', () => {
      setup({ steps: DEMO_SCRIPT, storedStep: 7 });
      expect(text('demo-prof-check')).toContain('Datos para la calculadora del profesor');
      expect(text('demo-prof-check')).toContain('26.7691901%');
    });

    it('should switch cleanly between the 3 header tabs: Expo 20 min, Extra / Preguntas, and Glosario', () => {
      // Arrange
      setup({ steps: DEMO_SCRIPT });
      expect(text('demo-track-main')).toBe('Expo 20 min');
      expect(text('demo-track-extra')).toBe('Extra / Preguntas');
      expect(text('demo-tab-glossary')).toBe('Glosario');
      expect(text('demo-step-counter')).toBe('Paso 0 de 16');
      expect(q('demo-glossary')).toBeNull();

      // Act: switch to Extra / Preguntas
      click('demo-track-extra');
      expect(text('demo-step-counter')).toBe('Extra 1 de 3');
      expect(text('demo-step-title')).toContain('Jorge');
      expect(q('demo-glossary')).toBeNull();

      // Act: switch to Glosario
      click('demo-tab-glossary');
      expect(q('demo-glossary')).not.toBeNull();
      expect(q('demo-step-card')).toBeNull();

      // Act: switch back to Expo 20 min
      click('demo-track-main');
      expect(text('demo-step-counter')).toBe('Paso 0 de 16');
      expect(q('demo-glossary')).toBeNull();
    });

    it('should rebase dates dynamically from operationalDate in /api/health', () => {
      // Arrange: server reports operationalDate 2027-01-15
      const paso09Index = DEMO_SCRIPT.findIndex((s) => s.id === 'paso-09');
      setup({
        steps: DEMO_SCRIPT,
        storedStep: paso09Index,
        storedAction: 1,
        healthOperationalDate: '2027-01-15',
      });

      // Assert: Luis's cutoff and payment differ by exactly ten days.
      expect(text('demo-system-date')).toBe('15/01/2027');
      expect(text('demo-field-0')).toContain('13/01/2027');
      expect(text('demo-say')).toContain('13 de enero');
      expect(text('demo-say')).toContain('23 de enero');
    });

    it('should render uncropped guide screenshot, zoom modal, prepared voucher modal and drawer', () => {
      // Arrange
      const paso09Index = DEMO_SCRIPT.findIndex((s) => s.id === 'paso-12');
      setup({ steps: DEMO_SCRIPT, storedStep: paso09Index, storedAction: 0 });
      const writeText = spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());

      // Assert: uncropped guide card, balanced grid, and voucher banner
      expect(q('demo-guide-card')).not.toBeNull();
      const thumbClass = q('demo-guide-thumb')?.className ?? '';
      expect(thumbClass).toContain('object-contain');
      expect(thumbClass).not.toContain('max-h-[58vh]');
      expect(thumbClass).not.toContain('max-h-40');
      expect(thumbClass).not.toContain('object-cover');
      expect(el().querySelector('.lg\\:grid-cols-\\[1\\.25fr_1fr\\]')).not.toBeNull();
      expect(text('demo-guide-caption')).toContain('OP-778219');
      expect(text('demo-step-time-range')).toBe('14:00 - 15:30');
      expect(q('demo-say')?.className).toContain('whitespace-pre-line');

      // Act: zoom guide modal
      click('demo-guide-zoom-btn');
      expect(q<HTMLDialogElement>('demo-guide-dialog')?.open).toBeTrue();
      click('demo-guide-close');
      expect(q<HTMLDialogElement>('demo-guide-dialog')?.open).toBeFalse();

      // Act: open prepared voucher modal and copy operation
      click('demo-voucher-btn');
      expect(q<HTMLDialogElement>('demo-voucher-dialog')?.open).toBeTrue();
      expect(text('demo-voucher-modal-op')).toBe('OP-778219');
      click('demo-voucher-copy-op');
      expect(writeText).toHaveBeenCalledWith('OP-778219');
      click('demo-voucher-close');

      // Act: open header vouchers drawer
      click('demo-vouchers-drawer-btn');
      expect(q('demo-vouchers-drawer')).not.toBeNull();
      expect(text('demo-vouchers-drawer')).toContain('OP-884310');
    });
  });
});
