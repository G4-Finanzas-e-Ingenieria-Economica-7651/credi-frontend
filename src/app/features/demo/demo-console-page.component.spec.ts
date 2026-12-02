/**
 * Unit test suite for DemoConsolePageComponent (/demo): navigation, persistence, auto restore points,
 * confirmed restore actions, step rendering and the full-script view.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DEMO_KEY_STORAGE_KEY, DemoStatus } from './demo-api.service';
import { DEMO_STEP_STORAGE_KEY, DEMO_STEPS, DemoConsolePageComponent } from './demo-console-page.component';
import { DemoStep } from './demo-script.model';
import { DemoSyncService } from './demo-sync.service';

const STEPS: readonly DemoStep[] = [
  {
    id: 'preparacion',
    section: 'Antes de empezar',
    title: 'Preparar la demo',
    window: 'preparacion',
    actions: ['Despertar el servidor'],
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
    actions: ['Elegir perfil', 'Iniciar sesión'],
    show: ['Fecha 10/11/2026'],
    say: 'Credi digitaliza el cuaderno.',
    ifAsked: ['Es una demo con datos de prueba'],
    covers: ['Prueba 1', 'Verificación a'],
    optional: true,
    mutates: true,
    minutes: 1,
  },
  {
    id: 'cobranza',
    section: 'Tienda · Cobranza',
    title: 'Cobrar una cuota',
    window: 'tienda',
    actions: ['Abrir cobranza'],
    show: ['S/ 120.00'],
    say: 'Cobro en línea.',
    minutes: 3,
  },
  {
    id: 'cliente',
    section: 'Cliente',
    title: 'Ver mi cuenta',
    window: 'cliente',
    actions: ['Abrir cuenta'],
    show: ['Saldo'],
    say: 'El cliente ve su saldo.',
    minutes: 2,
  },
];

function statusBody(checkpointNames: string[] = []): DemoStatus {
  return {
    enabled: true,
    systemDate: '2026-11-10',
    systemDateTime: '2026-11-10T09:00:00',
    checkpoints: checkpointNames.map((name) => ({
      name,
      step: Number(name.split('-')[1]),
      createdAt: '2026-12-02T10:00:00Z',
    })),
    counts: { clients: 5, purchases: 3, payments: 2 },
  };
}

describe('DemoConsolePageComponent', () => {
  let fixture: ComponentFixture<DemoConsolePageComponent>;
  let httpMock: HttpTestingController;
  let syncSpy: jasmine.SpyObj<DemoSyncService>;

  interface SetupOptions {
    key?: boolean;
    storedStep?: number;
    checkpoints?: string[];
    steps?: readonly DemoStep[];
    healthOk?: boolean;
    statusError?: { status: number; body: object };
  }

  function setup(options: SetupOptions = {}): void {
    localStorage.removeItem(DEMO_KEY_STORAGE_KEY);
    localStorage.removeItem(DEMO_STEP_STORAGE_KEY);
    if (options.key) {
      localStorage.setItem(DEMO_KEY_STORAGE_KEY, 'clave-demo');
    }
    if (options.storedStep !== undefined) {
      localStorage.setItem(DEMO_STEP_STORAGE_KEY, String(options.storedStep));
    }
    syncSpy = jasmine.createSpyObj<DemoSyncService>('DemoSyncService', ['notifyRestored', 'listen']);
    TestBed.configureTestingModule({
      imports: [DemoConsolePageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DemoSyncService, useValue: syncSpy },
        { provide: DEMO_STEPS, useValue: options.steps ?? STEPS },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DemoConsolePageComponent);
    fixture.detectChanges();

    const health = httpMock.expectOne('/api/health');
    if (options.healthOk === false) {
      health.flush('down', { status: 503, statusText: 'Service Unavailable' });
    } else {
      health.flush({ status: 'UP' });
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

  function pressKey(key: string, code = key, target: EventTarget = document): void {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true }));
    fixture.detectChanges();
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
    localStorage.removeItem(DEMO_KEY_STORAGE_KEY);
    localStorage.removeItem(DEMO_STEP_STORAGE_KEY);
  });

  describe('Navigation', () => {
    it('should start on step 0 with the preparation step', () => {
      // Arrange / Act
      setup();

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 0 de 3');
      expect(text('demo-step-title')).toBe('Preparar la demo');
      expect(text('demo-step-window')).toBe('Preparación');
    });

    it('should move with the next and previous buttons and disable them at the bounds', () => {
      // Arrange
      setup();
      expect(q<HTMLButtonElement>('demo-prev-btn')?.disabled).toBeTrue();

      // Act
      click('demo-next-btn');

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 1 de 3');

      // Act
      click('demo-prev-btn');

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 0 de 3');

      // Act
      click('demo-next-btn');
      click('demo-next-btn');
      click('demo-next-btn');

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 3 de 3');
      expect(q<HTMLButtonElement>('demo-next-btn')?.disabled).toBeTrue();
    });

    it('should navigate with ArrowRight, Space and ArrowLeft', () => {
      // Arrange
      setup();

      // Act / Assert
      pressKey('ArrowRight');
      expect(text('demo-step-counter')).toBe('Paso 1 de 3');
      pressKey(' ', 'Space');
      expect(text('demo-step-counter')).toBe('Paso 2 de 3');
      pressKey('ArrowLeft');
      expect(text('demo-step-counter')).toBe('Paso 1 de 3');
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

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 0 de 3');
      input.remove();
    });

    it('should jump to any step from the step list and close the panel', () => {
      // Arrange
      setup();

      // Act
      click('demo-list-btn');
      expect(q('demo-list-panel')).not.toBeNull();
      click('demo-list-item-3');

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 3 de 3');
      expect(q('demo-list-panel')).toBeNull();
    });

    it('should show optional badge and restore point marker in the step list', () => {
      // Arrange
      setup({ key: true, checkpoints: ['paso-2'] });

      // Act
      click('demo-list-btn');

      // Assert
      expect(q('demo-list-item-1')?.textContent).toContain('Opcional');
      expect(q('demo-list-saved-2')).not.toBeNull();
      expect(q('demo-list-saved-1')).toBeNull();
    });

    it('should persist the current index and restore it on reload', () => {
      // Arrange
      setup();

      // Act
      click('demo-next-btn');
      click('demo-next-btn');

      // Assert
      expect(localStorage.getItem(DEMO_STEP_STORAGE_KEY)).toBe('2');
      fixture.destroy();

      // Act: a new console reads the stored position
      fixture = TestBed.createComponent(DemoConsolePageComponent);
      fixture.detectChanges();
      httpMock.expectOne('/api/health').flush({ status: 'UP' });
      fixture.detectChanges();

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 2 de 3');
    });

    it('should clamp an out-of-range stored index', () => {
      // Arrange / Act
      setup({ storedStep: 99 });

      // Assert
      expect(text('demo-step-counter')).toBe('Paso 3 de 3');
    });
  });

  describe('Auto restore points', () => {
    it('should PUT checkpoint paso-N with the key when moving forward with a valid key', () => {
      // Arrange
      setup({ key: true });

      // Act
      click('demo-next-btn');
      const req = expectCheckpointPut(1);

      // Assert
      expect(req.request.headers.get('X-Demo-Key')).toBe('clave-demo');
      req.flush(checkpointBody(1));
      fixture.detectChanges();
      expect(text('demo-toast')).toBe('Punto guardado ✓');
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
      click('demo-list-btn');
      click('demo-list-item-0');

      // Assert: afterEach httpMock.verify() fails on any unexpected PUT
      expect(text('demo-step-counter')).toBe('Paso 0 de 3');
    });

    it('should not call the API when moving forward without a key', () => {
      // Arrange
      setup();

      // Act
      click('demo-next-btn');

      // Assert: afterEach httpMock.verify() fails on any unexpected request
      expect(text('demo-step-counter')).toBe('Paso 1 de 3');
    });

    it('should show a warning toast when saving the checkpoint fails and keep navigating', () => {
      // Arrange
      setup({ key: true });

      // Act
      click('demo-next-btn');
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

    it('should store a valid key, show the system date and enable restore buttons', () => {
      // Arrange
      setup();
      expect(q<HTMLButtonElement>('demo-reset-btn')?.disabled).toBeTrue();
      expect(text('demo-restore-hint')).toContain('clave demo');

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

    it('should require confirmation before restoring and then POST restore and notify other tabs', () => {
      // Arrange
      setup({ key: true, storedStep: 2, checkpoints: ['paso-1', 'paso-2'] });

      // Act
      click('demo-repeat-btn');

      // Assert: dialog states exactly what happens and nothing was sent yet
      expect(text('demo-confirm-message')).toContain('paso-2');
      expect(text('demo-confirm-message')).toContain('Cobrar una cuota');
      httpMock.expectNone('/api/demo/checkpoints/paso-2/restore');

      // Act
      click('demo-confirm-accept');
      expect(q('demo-restoring')).not.toBeNull();
      const req = httpMock.expectOne('/api/demo/checkpoints/paso-2/restore');
      expect(req.request.method).toBe('POST');
      req.flush({
        restored: 'paso-2',
        removedCheckpoints: [],
        status: statusBody(['paso-1', 'paso-2']),
      });
      fixture.detectChanges();

      // Assert
      expect(syncSpy.notifyRestored).toHaveBeenCalledOnceWith('paso-2');
      expect(q('demo-restoring')).toBeNull();
      expect(text('demo-toast')).toBe(
        'Base restaurada. Si la app está en otro dispositivo, recárgala (F5).',
      );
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
    it('should render login box with copy buttons, route, optional badge, mutates marker and chips', () => {
      // Arrange
      setup({ storedStep: 1 });
      const writeText = spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());

      // Assert
      expect(text('demo-step-route')).toBe('/login');
      expect(text('demo-login-user')).toBe('admin@donjose.pe');
      expect(text('demo-login-password')).toBe('Secreta2026!');
      expect(q('demo-step-optional')?.textContent).toContain('Opcional');
      expect(q('demo-step-mutates')).not.toBeNull();
      expect(el().querySelectorAll('[data-testid="demo-covers"] li').length).toBe(2);
      expect(q('demo-if-asked')?.textContent).toContain('Es una demo con datos de prueba');
      expect(text('demo-step-minutes')).toBe('≈ 1 min');
      expect(el().querySelectorAll('[data-testid="demo-actions"] li').length).toBe(2);
      expect(text('demo-say')).toBe('“Credi digitaliza el cuaderno.”');

      // Act
      click('demo-copy-user');
      click('demo-copy-password');

      // Assert
      expect(writeText.calls.allArgs()).toEqual([['admin@donjose.pe'], ['Secreta2026!']]);
    });

    it('should render a step without optional fields', () => {
      // Arrange / Act
      setup({ storedStep: 2 });

      // Assert
      expect(text('demo-step-title')).toBe('Cobrar una cuota');
      expect(q('demo-step-route')).toBeNull();
      expect(q('demo-step-login')).toBeNull();
      expect(q('demo-if-asked')).toBeNull();
      expect(q('demo-covers')).toBeNull();
      expect(q('demo-step-optional')).toBeNull();
      expect(q('demo-step-mutates')).toBeNull();
      expect(text('demo-show')).toBe('S/ 120.00');
    });

    it('should render a friendly message when the script is empty', () => {
      // Arrange / Act
      setup({ steps: [] });

      // Assert
      expect(q('demo-empty')).not.toBeNull();
      expect(q<HTMLButtonElement>('demo-next-btn')?.disabled).toBeTrue();
    });
  });

  describe('Full script view', () => {
    it('should list every step and print through window.print', () => {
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

      // Act
      click('demo-print-btn');

      // Assert
      expect(printSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('Server and timer', () => {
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

    it('should show the elapsed timer and reset it on click', () => {
      // Arrange
      setup();

      // Act
      click('demo-timer');

      // Assert
      expect(text('demo-timer')).toBe('00:00');
    });
  });
});
