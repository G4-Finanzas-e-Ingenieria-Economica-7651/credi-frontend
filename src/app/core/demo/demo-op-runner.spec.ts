/**
 * Unit test suite for DemoOpRunner: typing effect, selects, checkboxes, clicks, waits, cancellation
 * and navigation, exercised against a host component with real DOM events.
 */
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import {
  DemoOpError,
  DemoOpRunner,
  DemoRunCancelledError,
  DemoTiming,
  matchSelectOption,
  normalizeDemoText,
} from './demo-op-runner';

const FAST: DemoTiming = { typingMinMs: 0, typingMaxMs: 0, pollMs: 5, timeoutMs: 120, flashMs: 5 };

@Component({
  standalone: true,
  template: `
    <input
      type="text"
      data-testid="txt"
      (input)="onInput($event)"
      (change)="log('change')"
      (blur)="log('blur')"
    />
    <input type="password" data-testid="password" />
    <p data-testid="echo">{{ echo() }}</p>
    <input type="date" data-testid="day" (input)="log('day-input')" (change)="log('day-change')" />
    <input type="text" data-testid="locked" [disabled]="locked()" />
    <select data-testid="pick" (change)="log('pick:' + pickValue($event))">
      <option value="A">Alfa</option>
      <option value="B">Beta número</option>
      <option value="C">Cuotas (desde mañana)</option>
    </select>
    <input type="search" data-testid="client-search" (input)="clientQuery.set(pickValue($event))" />
    <select data-testid="client-pick" (change)="selectedClient.set(pickValue($event))">
      <option value="">Elige un cliente</option>
      @if (clientQuery() === '72819043') {
        <option value="cli-001">72819043 · Maria Isabel Mendoza Flores</option>
      }
      <option value="cli-003">Jorge Luis Benitez Prado · 10928374 (BLOQUEADO)</option>
      <option value="cli-006">Jorge Manuel Benítez Perez · 12345678</option>
    </select>
    <input type="checkbox" data-testid="chk" (change)="log('chk')" />
    <button type="button" data-testid="btn" (click)="log('click')">Abrir</button>
    @if (late()) {
      <span data-testid="late">tarde</span>
    }
  `,
})
class HostComponent {
  readonly echo = signal('');
  readonly late = signal(false);
  readonly locked = signal(false);
  readonly clientQuery = signal('');
  readonly selectedClient = signal('');
  readonly events: string[] = [];

  log(event: string): void {
    this.events.push(event);
  }

  onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.echo.set(value);
    this.events.push(`input:${value}`);
  }

  pickValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }
}

@Component({ standalone: true, template: '' })
class BlankComponent {}

describe('DemoOpRunner', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let runner: DemoOpRunner;
  let router: Router;
  let cancelled: boolean;

  const notCancelled = () => cancelled;

  function q<T extends HTMLElement>(testid: string): T {
    return (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`) as T;
  }

  beforeEach(() => {
    cancelled = false;
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideRouter([
          { path: 'a', component: BlankComponent },
          { path: 'b', component: BlankComponent },
          { path: 'moved', redirectTo: 'a' },
        ]),
      ],
    });
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
    router = TestBed.inject(Router);
    runner = new DemoOpRunner(router, document, FAST);
  });

  describe('fill', () => {
    it('should type character by character with input events, then change and echo to the view', async () => {
      // Act
      await runner.run([{ op: 'fill', testid: 'txt', value: 'Ana' }], notCancelled);
      fixture.detectChanges();

      // Assert
      expect(q<HTMLInputElement>('txt').value).toBe('Ana');
      expect(host.events).toEqual(['input:A', 'input:An', 'input:Ana', 'change']);
      expect(q('echo').textContent).toBe('Ana');
    });

    it('should clear previous text before typing', async () => {
      // Arrange
      q<HTMLInputElement>('txt').value = 'viejo';

      // Act
      await runner.run([{ op: 'fill', testid: 'txt', value: 'ok' }], notCancelled);

      // Assert
      expect(host.events[0]).toBe('input:');
      expect(q<HTMLInputElement>('txt').value).toBe('ok');
    });

    it('should apply an instant fill without intermediate input events or repeat changes', async () => {
      const op = { op: 'fill', testid: 'txt', value: 'Ana', instant: true } as const;
      q<HTMLInputElement>('txt').value = 'viejo';

      await runner.run([op, op], notCancelled);
      fixture.detectChanges();

      expect(host.events).toEqual(['input:Ana', 'change']);
      expect(q('echo').textContent).toBe('Ana');
    });

    it('should refill both live inputs when the form is replaced after the credentials are entered', async () => {
      const identifier = q<HTMLInputElement>('txt');
      const password = q<HTMLInputElement>('password');
      password.addEventListener('change', () => {
        setTimeout(() => {
          for (const input of [identifier, password]) {
            const replacement = input.cloneNode() as HTMLInputElement;
            replacement.value = '';
            input.replaceWith(replacement);
          }
        }, 0);
      }, { once: true });

      await runner.run([
        { op: 'fill', testid: 'txt', value: 'example-user', verify: true },
        { op: 'fill', testid: 'password', value: 'example-value', verify: true },
      ], notCancelled);

      expect(q('txt')).not.toBe(identifier);
      expect(q('password')).not.toBe(password);
      expect(q<HTMLInputElement>('txt').value).toBe('example-user');
      expect(q<HTMLInputElement>('password').value).toBe('example-value');
    });

    it('should report the field when a verified fill is cleared on both attempts', async () => {
      const input = q<HTMLInputElement>('password');
      const clear = jasmine.createSpy('clear').and.callFake(() => {
        setTimeout(() => { input.value = ''; }, 0);
      });
      input.addEventListener('change', clear);

      const failure = await runner.run([
        { op: 'fill', testid: 'password', value: 'example-value', field: 'Contraseña', verify: true },
      ], notCancelled).catch((err: unknown) => err);

      expect(clear).toHaveBeenCalledTimes(2);
      expect(failure).toBeInstanceOf(DemoOpError);
      expect(failure).toEqual(jasmine.objectContaining({ field: 'Contraseña' }));
    });

    it('should fire blur when requested, even if the window does not own focus', async () => {
      // Act
      await runner.run([{ op: 'fill', testid: 'txt', value: 'x', blur: true }], notCancelled);

      // Assert
      expect(host.events.filter((e) => e === 'blur').length).toBeGreaterThanOrEqual(1);
    });

    it('should not blur when not requested', async () => {
      // Act
      await runner.run([{ op: 'fill', testid: 'txt', value: 'x' }], notCancelled);

      // Assert
      expect(host.events).not.toContain('blur');
    });

    it('should set date inputs at once with a single input event', async () => {
      // Act
      await runner.run([{ op: 'fill', testid: 'day', value: '2026-11-28' }], notCancelled);

      // Assert
      expect(q<HTMLInputElement>('day').value).toBe('2026-11-28');
      expect(host.events).toEqual(['day-input', 'day-change']);
    });

    it('should briefly outline the filled field', async () => {
      // Act
      await runner.run([{ op: 'fill', testid: 'txt', value: 'x' }], notCancelled);

      // Assert
      expect(q<HTMLInputElement>('txt').style.outline).toContain('solid');
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(q<HTMLInputElement>('txt').style.outline).toBe('');
    });

    it('should report the field label when the element never appears', async () => {
      // Act
      const failure = await runner
        .run([{ op: 'fill', testid: 'missing', value: 'x', field: 'DNI / CE' }], notCancelled)
        .catch((err: unknown) => err);

      // Assert
      expect(failure).toBeInstanceOf(DemoOpError);
      expect((failure as DemoOpError).field).toBe('DNI / CE');
      expect((failure as DemoOpError).message).toContain('missing');
    });

    it('should reject a target that is not a text field', async () => {
      // Act
      const failure = await runner
        .run([{ op: 'fill', testid: 'btn', value: 'x', field: 'Botón' }], notCancelled)
        .catch((err: unknown) => err);

      // Assert
      expect(failure).toBeInstanceOf(DemoOpError);
    });

    it('should wait for a disabled field to become enabled', async () => {
      // Arrange
      host.locked.set(true);
      fixture.detectChanges();
      setTimeout(() => {
        host.locked.set(false);
        fixture.detectChanges();
      }, 30);

      // Act
      await runner.run([{ op: 'fill', testid: 'locked', value: 'listo' }], notCancelled);

      // Assert
      expect(q<HTMLInputElement>('locked').value).toBe('listo');
    });

    it('should fail when a field stays disabled', async () => {
      // Arrange
      host.locked.set(true);
      fixture.detectChanges();

      // Act
      const failure = await runner
        .run([{ op: 'fill', testid: 'locked', value: 'x' }], notCancelled)
        .catch((err: unknown) => err);

      // Assert
      expect((failure as DemoOpError).message).toContain('deshabilitado');
    });
  });

  describe('select', () => {
    it('should select by value and fire change', async () => {
      // Act
      await runner.run([{ op: 'select', testid: 'pick', value: 'B' }], notCancelled);

      // Assert
      expect(q<HTMLSelectElement>('pick').value).toBe('B');
      expect(host.events).toEqual(['pick:B']);
    });

    it('should apply an ISO date to the canonical option and verify the replacement select', async () => {
      // Arrange
      const requested = '2026-12-01';
      const canonical = '2026-12-01T23:59:00';
      const select = q<HTMLSelectElement>('pick');
      select.replaceChildren(new Option('Corte anterior', '2026-11-28'), new Option('01/12/2026', canonical));
      const replacement = select.cloneNode(false) as HTMLSelectElement;
      replacement.add(new Option('01/12/2026 · pago 11/12', canonical));
      select.addEventListener('change', () => select.replaceWith(replacement));

      // Act
      await runner.run([{ op: 'select', testid: 'pick', value: requested, matchByDate: true }], notCancelled);

      // Assert
      expect(host.events).toEqual([`pick:${canonical}`]);
      expect(q<HTMLSelectElement>('pick')).toBe(replacement);
      expect(replacement.value).toBe(canonical);
    });

    for (const fallback of ['', '2026-11-28T23:59:00']) {
      it(`should fail when the reloaded date select has ${fallback || 'an empty value'}`, async () => {
        // Arrange
        const select = q<HTMLSelectElement>('pick');
        select.replaceChildren(new Option('Corte anterior', '2026-11-28'), new Option('01/12/2026', '2026-12-01'));
        const replacement = select.cloneNode(false) as HTMLSelectElement;
        replacement.add(new Option('Corte no solicitado', fallback));
        select.addEventListener('change', () => select.replaceWith(replacement));

        // Act
        const failure = await runner.run([
          { op: 'select', testid: 'pick', value: '2026-12-01', field: 'Corte', matchByDate: true },
        ], notCancelled).catch((err: unknown) => err);

        // Assert
        expect(failure).toBeInstanceOf(DemoOpError);
        expect((failure as DemoOpError).field).toBe('Corte');
        expect((failure as DemoOpError).message).toContain('01');
      });
    }

    it('should select by a word in the option label', async () => {
      // Act
      await runner.run([{ op: 'select', testid: 'pick', value: 'cuotas' }], notCancelled);

      // Assert
      expect(q<HTMLSelectElement>('pick').value).toBe('C');
    });

    it('should select by contained text', async () => {
      // Act
      await runner.run([{ op: 'select', testid: 'pick', value: 'numero' }], notCancelled);

      // Assert
      expect(q<HTMLSelectElement>('pick').value).toBe('B');
    });

    it('should choose a client from the filtered select and update the component state', async () => {
      // Arrange: the app renders the filtered options on the next change detection pass.
      q<HTMLInputElement>('client-search').addEventListener('change', () => {
        setTimeout(() => fixture.detectChanges(), 15);
      });

      // Act
      await runner.run(
        [
          { op: 'fill', testid: 'client-search', value: '72819043' },
          { op: 'select', testid: 'client-pick', value: 'MARÍA Mendoza' },
        ],
        notCancelled,
      );

      // Assert
      expect(host.selectedClient()).toBe('cli-001');
    });

    it('should report ambiguous clients with their labels and leave the selection unchanged', async () => {
      // Act
      const failure = await runner
        .run([{ op: 'select', testid: 'client-pick', value: 'Jorge Benítez', field: 'Cliente' }], notCancelled)
        .catch((err: unknown) => err);

      // Assert
      expect(failure).toBeInstanceOf(DemoOpError);
      expect((failure as DemoOpError).field).toBe('Cliente');
      expect((failure as DemoOpError).message).toContain('Varias opciones coinciden con «Jorge Benítez»');
      expect((failure as DemoOpError).message).toContain('10928374');
      expect((failure as DemoOpError).message).toContain('12345678');
      expect(host.selectedClient()).toBe('');
    });

    it('should not fire change when the option is already selected', async () => {
      // Act
      await runner.run([{ op: 'select', testid: 'pick', value: 'A' }], notCancelled);

      // Assert
      expect(host.events).toEqual([]);
    });

    it('should fail with the field label when the option does not exist', async () => {
      // Act
      const failure = await runner
        .run([{ op: 'select', testid: 'pick', value: 'Zeta', field: 'Cliente' }], notCancelled)
        .catch((err: unknown) => err);

      // Assert
      expect((failure as DemoOpError).field).toBe('Cliente');
      expect((failure as DemoOpError).message).toContain('Zeta');
    });

    it('should skip silently when the option is missing and the op is optional', async () => {
      // Act
      await runner.run([{ op: 'select', testid: 'pick', value: 'Zeta', optional: true }], notCancelled);

      // Assert
      expect(host.events).toEqual([]);
    });
  });

  describe('check, click and scroll', () => {
    it('should toggle a checkbox only when its state differs', async () => {
      // Act
      await runner.run(
        [
          { op: 'check', testid: 'chk', checked: true },
          { op: 'check', testid: 'chk', checked: true },
          { op: 'check', testid: 'chk', checked: false },
        ],
        notCancelled,
      );

      // Assert
      expect(q<HTMLInputElement>('chk').checked).toBeFalse();
      expect(host.events).toEqual(['chk', 'chk']);
    });

    it('should click an opener', async () => {
      // Act
      await runner.run([{ op: 'click', testid: 'btn' }], notCancelled);

      // Assert
      expect(host.events).toEqual(['click']);
    });

    it('should skip the click when the guard element already exists', async () => {
      // Act
      await runner.run([{ op: 'click', testid: 'btn', skipIfPresent: 'chk' }], notCancelled);

      // Assert
      expect(host.events).toEqual([]);
    });

    it('should open a details element once when its content guards the summary click', async () => {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      const content = document.createElement('p');
      summary.dataset['testid'] = 'schedule-toggle';
      summary.textContent = 'Ver cronograma';
      content.dataset['testid'] = 'schedule';
      content.textContent = 'Cuotas';
      details.append(summary, content);
      document.body.appendChild(details);

      try {
        const ops = [
          { op: 'click', testid: 'schedule-toggle', skipIfPresent: 'schedule' },
          { op: 'waitFor', testid: 'schedule' },
        ] as const;
        await runner.run(ops, notCancelled);
        expect(details.open).toBeTrue();
        await runner.run(ops, notCancelled);
        expect(details.open).toBeTrue();
      } finally {
        details.remove();
      }
    });

    it('should scroll the element into view', async () => {
      // Arrange
      const spy = spyOn(Element.prototype, 'scrollIntoView');

      // Act
      await runner.run([{ op: 'scrollTo', testid: 'btn' }], notCancelled);

      // Assert
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('waiting and cancelling', () => {
    it('should wait for an element that appears later', async () => {
      // Arrange
      setTimeout(() => {
        host.late.set(true);
        fixture.detectChanges();
      }, 30);

      // Act / Assert
      await expectAsync(runner.run([{ op: 'waitFor', testid: 'late' }], notCancelled)).toBeResolved();
    });

    it('should fail after the timeout when the element never appears', async () => {
      // Act
      const failure = await runner
        .run([{ op: 'waitFor', testid: 'nunca', timeoutMs: 30 }], notCancelled)
        .catch((err: unknown) => err);

      // Assert
      expect(failure).toBeInstanceOf(DemoOpError);
    });

    it('should pause for the requested time', async () => {
      // Arrange
      const start = Date.now();

      // Act
      await runner.run([{ op: 'wait', ms: 40 }], notCancelled);

      // Assert
      expect(Date.now() - start).toBeGreaterThanOrEqual(35);
    });

    it('should abort with a cancellation error', async () => {
      // Arrange
      cancelled = true;

      // Act
      const failure = await runner
        .run([{ op: 'click', testid: 'btn' }], notCancelled)
        .catch((err: unknown) => err);

      // Assert
      expect(failure).toBeInstanceOf(DemoRunCancelledError);
      expect(host.events).toEqual([]);
    });
  });

  describe('navigate', () => {
    it('should navigate through the router', async () => {
      // Act
      await runner.run([{ op: 'navigate', url: '/a' }], notCancelled);

      // Assert
      expect(router.url).toBe('/a');
    });

    it('should skip navigation when already on that path', async () => {
      // Arrange
      await router.navigateByUrl('/b?x=1');
      const spy = spyOn(router, 'navigateByUrl').and.callThrough();

      // Act
      await runner.run([{ op: 'navigate', url: '/b' }], notCancelled);

      // Assert
      expect(spy).not.toHaveBeenCalled();
    });

    it('should navigate when the requested query differs', async () => {
      // Arrange
      await router.navigateByUrl('/b?x=1');

      // Act
      await runner.run([{ op: 'navigate', url: '/b?x=2' }], notCancelled);

      // Assert
      expect(router.url).toBe('/b?x=2');
    });

    it('should fail when the app redirects somewhere else', async () => {
      // Act
      const failure = await runner
        .run([{ op: 'navigate', url: '/moved', field: 'Ruta' }], notCancelled)
        .catch((err: unknown) => err);

      // Assert
      expect(failure).toBeInstanceOf(DemoOpError);
      expect((failure as DemoOpError).message).toContain('/moved');
    });
  });
});

describe('matchSelectOption and normalizeDemoText', () => {
  function select(...options: [string, string][]): HTMLSelectElement {
    const el = document.createElement('select');
    options.forEach(([value, text]) => el.add(new Option(text, value)));
    return el;
  }

  it('should prefer an exact value over text matches', () => {
    // Arrange
    const el = select(['x', 'B'], ['B', 'otra']);

    // Assert
    expect(matchSelectOption(el, 'B')?.value).toBe('B');
  });

  it('should match a value prefix such as an ISO date', () => {
    // Arrange
    const el = select(['2026-11-17T00:00:00', '17/11/2026'], ['2026-12-02T00:00:00', '02/12/2026']);

    // Assert
    expect(matchSelectOption(el, '2026-12-02')?.text).toBe('02/12/2026');
  });

  it('should prefer an exact normalized label over partial name matches', () => {
    // Arrange
    const el = select(['cli-001', 'María Isabel Mendoza Flores · 72819043'], ['cli-006', 'Maria Mendoza']);

    // Assert
    expect(matchSelectOption(el, 'MARÍA Mendoza')?.value).toBe('cli-006');
  });

  it('should match every requested word regardless of order, accents and case', () => {
    // Arrange
    const el = select(
      ['cli-002', 'Carlos Alberto Ramos Silva · 41526374'],
      ['cli-003', 'Jorge Luis Benitez Prado · 10928374 (BLOQUEADO)'],
      ['cli-004', '46829105 · Elena Sofia Vargas Paredes'],
    );

    // Assert
    expect(matchSelectOption(el, 'Carlos Ramos')?.value).toBe('cli-002');
    expect(matchSelectOption(el, 'BENÍTEZ Jorge')?.value).toBe('cli-003');
    expect(matchSelectOption(el, 'elena vargas')?.value).toBe('cli-004');
    expect(matchSelectOption(el, 'Elena Ramos')).toBeNull();
  });

  it('should match the whole installment count', () => {
    // Arrange
    const el = select(['13', '13 cuotas (desde enero)'], ['3', '3 cuotas (desde enero)']);

    // Assert
    expect(matchSelectOption(el, '3 cuotas')?.value).toBe('3');
  });

  it('should return null when nothing matches', () => {
    // Assert
    expect(matchSelectOption(select(['a', 'Alfa']), 'zzz')).toBeNull();
  });

  it('should strip accents, case and extra spaces', () => {
    // Assert
    expect(normalizeDemoText('  María   MENDOZA ')).toBe('maria mendoza');
  });
});
