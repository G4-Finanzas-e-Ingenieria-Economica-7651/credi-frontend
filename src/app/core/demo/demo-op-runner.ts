import { InjectionToken } from '@angular/core';
import { Router } from '@angular/router';
import { DemoFillOp, DemoOp, DemoSelectOp } from './demo-protocol';

/** Timings of the autofill; shortened in tests. */
export interface DemoTiming {
  /** Minimum delay between typed characters. */
  readonly typingMinMs: number;
  /** Maximum delay between typed characters. */
  readonly typingMaxMs: number;
  /** Polling interval while waiting for an element. */
  readonly pollMs: number;
  /** Default wait for an element to appear. */
  readonly timeoutMs: number;
  /** How long a filled field keeps its highlight. */
  readonly flashMs: number;
}

/** Autofill timings; overridable in tests. */
export const DEMO_TIMING = new InjectionToken<DemoTiming>('DEMO_TIMING', {
  providedIn: 'root',
  factory: () => ({ typingMinMs: 15, typingMaxMs: 25, pollMs: 50, timeoutMs: 8000, flashMs: 600 }),
});

/** Failure of one op; carries the console field label so the presenter can type it by hand. */
export class DemoOpError extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = 'DemoOpError';
  }
}

/** Thrown when a run is cancelled while executing. */
export class DemoRunCancelledError extends Error {
  constructor() {
    super('Ejecución cancelada');
    this.name = 'DemoRunCancelledError';
  }
}

const INSTANT_INPUT_TYPES = new Set(['date', 'datetime-local', 'time', 'month', 'week', 'color', 'range']);
const FLASH_OUTLINE = '2px solid rgba(16, 185, 129, 0.7)';

/**
 * Normalizes text for lenient comparison: lowercase, no diacritics, collapsed whitespace.
 *
 * @param text Text to normalize.
 * @returns Normalized text.
 */
export function normalizeDemoText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Finds the option of a select that best matches a requested value or label.
 *
 * @param select Native select element.
 * @param wanted Option value or words from the option label.
 * @param field Console label to report if the match is ambiguous.
 * @param matchByDate Whether to match an ISO date against the calendar day of the option value.
 * @returns Matching option, or null.
 */
export function matchSelectOption(
  select: HTMLSelectElement,
  wanted: string,
  field?: string,
  matchByDate = false,
): HTMLOptionElement | null {
  if (matchByDate) {
    const options = Array.from(select.options);
    return options.find(({ value }) => value === wanted)
      ?? options.find(({ value }) => value.slice(0, 10) === wanted)
      ?? null;
  }
  const options = Array.from(select.options, (option) => ({
    option,
    value: normalizeDemoText(option.value),
    label: normalizeDemoText(option.label),
  }));
  const target = normalizeDemoText(wanted);
  const words = target.match(/[\p{L}\p{N}]+/gu) ?? [];
  let matches = options.filter(({ option }) => option.value === wanted);
  if (matches.length === 0) {
    matches = options.filter(({ value }) => value === target);
  }
  if (matches.length === 0) {
    matches = options.filter(({ label }) => label === target);
  }
  if (matches.length === 0 && target !== '') {
    matches = options.filter(({ value, label }) => {
      const labelWords: string[] = label.match(/[\p{L}\p{N}]+/gu) ?? [];
      return value.startsWith(target) || (words.length > 0 && words.every((word) => labelWords.includes(word)));
    });
  }
  if (matches.length > 1) {
    const labels = matches.map(({ option }) => option.label).join(' / ');
    throw new DemoOpError(`Varias opciones coinciden con «${wanted}»: ${labels}`, field);
  }
  return matches[0]?.option ?? null;
}

/**
 * Executes demo ops against the live DOM: navigation through the Router, waiting for elements,
 * typing with a natural effect (native value setter plus input/change events), selects,
 * checkboxes and opener clicks. Meant to run inside Angular's zone.
 */
export class DemoOpRunner {
  constructor(
    private readonly router: Router,
    private readonly doc: Document,
    private readonly timing: DemoTiming,
  ) {}

  /**
   * Runs the ops in order.
   *
   * @param ops Ops to execute.
   * @param isCancelled Polled between ops and while waiting; true aborts the run.
   * @throws DemoOpError when an element or option is missing; DemoRunCancelledError when cancelled.
   */
  async run(ops: readonly DemoOp[], isCancelled: () => boolean): Promise<void> {
    for (const op of ops) {
      if (isCancelled()) {
        throw new DemoRunCancelledError();
      }
      await this.execute(op, isCancelled);
    }
    const verifiedFills = ops.filter((op): op is DemoFillOp => op.op === 'fill' && op.verify === true);
    if (verifiedFills.length > 0) {
      await this.verifyFills(verifiedFills, isCancelled);
    }
  }

  private async execute(op: DemoOp, isCancelled: () => boolean): Promise<void> {
    switch (op.op) {
      case 'navigate':
        return this.navigate(op.url, op.field);
      case 'waitFor':
        await this.waitForElement(op.testid, { timeoutMs: op.timeoutMs, field: op.field }, isCancelled);
        return;
      case 'wait':
        return this.sleep(op.ms);
      case 'fill':
        return this.fill(op, isCancelled);
      case 'select':
        return this.select(op, isCancelled);
      case 'check':
        return this.check(op.testid, op.checked, op.field, isCancelled);
      case 'click':
        return this.click(op.testid, op.skipIfPresent, op.field, isCancelled);
      case 'scrollTo':
        return this.scrollTo(op.testid, op.field, isCancelled);
    }
  }

  // ---------- Ops ----------

  private async navigate(url: string, field?: string): Promise<void> {
    const [targetPath, targetQuery] = url.split('?');
    const [currentPath, currentQuery] = this.router.url.split('?');
    if (targetPath === currentPath && (!targetQuery || targetQuery === currentQuery)) {
      return;
    }
    await this.router.navigateByUrl(url);
    if (this.router.url.split('?')[0] !== targetPath) {
      throw new DemoOpError(`No se pudo abrir ${targetPath} (la app redirigió a ${this.router.url})`, field);
    }
  }

  private async fill(
    { testid, value, instant, blur, field }: DemoFillOp,
    isCancelled: () => boolean,
  ): Promise<void> {
    const el = await this.waitForElement(testid, { enabled: true, field }, isCancelled);
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
      throw new DemoOpError(`«${testid}» no es un campo de texto`, field);
    }
    this.reveal(el);
    el.focus({ preventScroll: true });
    if (instant && el.value === value) {
      if (blur) {
        this.blur(el);
      }
      this.flash(el);
      return;
    }
    if (instant || (el instanceof HTMLInputElement && INSTANT_INPUT_TYPES.has(el.type))) {
      this.setNativeValue(el, value);
      this.dispatch(el, 'input');
    } else {
      if (el.value !== '') {
        this.setNativeValue(el, '');
        this.dispatch(el, 'input');
      }
      for (let i = 1; i <= value.length; i++) {
        if (isCancelled()) {
          throw new DemoRunCancelledError();
        }
        this.setNativeValue(el, value.slice(0, i));
        this.dispatch(el, 'input');
        await this.sleep(this.typingDelay());
      }
    }
    this.dispatch(el, 'change');
    if (blur) {
      this.blur(el);
    }
    this.flash(el);
  }

  private async verifyFills(fills: readonly DemoFillOp[], isCancelled: () => boolean): Promise<void> {
    // Check the current DOM together after focus changes and deferred form updates have run.
    await this.sleep(this.timing.pollMs);
    if (isCancelled()) {
      throw new DemoRunCancelledError();
    }
    const missing = fills.filter((op) => !this.hasFilledValue(op));
    if (missing.length === 0) {
      return;
    }
    for (const op of missing) {
      await this.fill(op, isCancelled);
    }
    await this.sleep(this.timing.pollMs);
    if (isCancelled()) {
      throw new DemoRunCancelledError();
    }
    const failed = fills.find((op) => !this.hasFilledValue(op));
    if (failed) {
      throw new DemoOpError(`No se conservó el valor en «${failed.field ?? failed.testid}»`, failed.field);
    }
  }

  private hasFilledValue({ testid, value }: DemoFillOp): boolean {
    const el = this.findElement(testid);
    return (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.value === value;
  }

  private async select(op: DemoSelectOp, isCancelled: () => boolean): Promise<void> {
    const { testid, value: wanted, optional, field, matchByDate } = op;
    const el = await this.waitForElement(testid, { enabled: true, field }, isCancelled);
    if (!(el instanceof HTMLSelectElement)) {
      throw new DemoOpError(`«${testid}» no es una lista desplegable`, field);
    }
    const deadline = Date.now() + this.timing.timeoutMs;
    let option = matchSelectOption(el, wanted, field, matchByDate);
    while (!option && !optional && Date.now() < deadline) {
      await this.sleep(this.timing.pollMs);
      if (isCancelled()) {
        throw new DemoRunCancelledError();
      }
      option = matchSelectOption(el, wanted, field, matchByDate);
    }
    if (!option) {
      if (optional) {
        return;
      }
      throw new DemoOpError(`No existe la opción «${wanted}»`, field);
    }
    this.reveal(el);
    if (el.value !== option.value) {
      this.setNativeValue(el, option.value);
      this.dispatch(el, 'input');
      this.dispatch(el, 'change');
    }
    const selected = matchByDate ? await this.waitForSelectedDate(op, isCancelled) : el;
    this.flash(selected);
  }

  private async waitForSelectedDate(op: DemoSelectOp, isCancelled: () => boolean): Promise<HTMLSelectElement> {
    const { testid, value, field } = op;
    const deadline = Date.now() + this.timing.timeoutMs;
    do {
      // Changing the cutoff may replace the select while the overview reloads.
      await this.sleep(this.timing.pollMs);
      if (isCancelled()) {
        throw new DemoRunCancelledError();
      }
      const current = this.findElement(testid);
      if (current instanceof HTMLSelectElement && current.value && current.value.slice(0, 10) === value) {
        return current;
      }
    } while (Date.now() < deadline);
    throw new DemoOpError(`No quedó seleccionado el corte «${value}»`, field);
  }

  private async check(
    testid: string,
    checked: boolean,
    field: string | undefined,
    isCancelled: () => boolean,
  ): Promise<void> {
    const el = await this.waitForElement(testid, { enabled: true, field }, isCancelled);
    if (!(el instanceof HTMLInputElement) || el.type !== 'checkbox') {
      throw new DemoOpError(`«${testid}» no es una casilla`, field);
    }
    this.reveal(el);
    if (el.checked !== checked) {
      el.click();
    }
    this.flash(el);
  }

  private async click(
    testid: string,
    skipIfPresent: string | undefined,
    field: string | undefined,
    isCancelled: () => boolean,
  ): Promise<void> {
    if (skipIfPresent && this.findElement(skipIfPresent)) {
      return;
    }
    const el = await this.waitForElement(testid, { enabled: true, field }, isCancelled);
    this.reveal(el);
    this.flash(el);
    el.click();
  }

  private async scrollTo(testid: string, field: string | undefined, isCancelled: () => boolean): Promise<void> {
    const el = await this.waitForElement(testid, { field }, isCancelled);
    const tall = el.getBoundingClientRect().height > (this.doc.defaultView?.innerHeight ?? 800);
    el.scrollIntoView({ behavior: 'smooth', block: tall ? 'start' : 'center' });
  }

  // ---------- DOM helpers ----------

  private findElement(testid: string): HTMLElement | null {
    const escaped = testid.replace(/["\\]/g, '\\$&');
    const all = Array.from(this.doc.querySelectorAll<HTMLElement>(`[data-testid="${escaped}"]`));
    // A collapsed <details> can still report layout rectangles for its hidden content.
    return all.find((el) => el.checkVisibility?.() ?? (el.getClientRects().length > 0)) ?? null;
  }

  private async waitForElement(
    testid: string,
    options: { timeoutMs?: number; enabled?: boolean; field?: string },
    isCancelled: () => boolean,
  ): Promise<HTMLElement> {
    const deadline = Date.now() + (options.timeoutMs ?? this.timing.timeoutMs);
    for (;;) {
      const el = this.findElement(testid);
      if (el && !(options.enabled && this.isDisabled(el))) {
        return el;
      }
      if (isCancelled()) {
        throw new DemoRunCancelledError();
      }
      if (Date.now() >= deadline) {
        throw new DemoOpError(
          el ? `«${testid}» sigue deshabilitado` : `No apareció «${testid}»`,
          options.field,
        );
      }
      await this.sleep(this.timing.pollMs);
    }
  }

  private isDisabled(el: HTMLElement): boolean {
    return 'disabled' in el && (el as HTMLInputElement).disabled === true;
  }

  private setNativeValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string): void {
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set;
    if (setter) {
      setter.call(el, value);
    } else {
      el.value = value;
    }
  }

  private dispatch(el: HTMLElement, type: 'input' | 'change'): void {
    el.dispatchEvent(new Event(type, { bubbles: true }));
  }

  private blur(el: HTMLElement): void {
    let fired = false;
    const mark = () => (fired = true);
    el.addEventListener('blur', mark, { once: true });
    el.blur();
    el.removeEventListener('blur', mark);
    if (!fired) {
      // The window may not own system focus (presenter works in the console), so no native blur.
      el.dispatchEvent(new FocusEvent('blur'));
    }
  }

  private reveal(el: HTMLElement): void {
    const rect = el.getBoundingClientRect();
    const height = this.doc.defaultView?.innerHeight ?? 800;
    if (rect.top < 80 || rect.bottom > height - 40) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  private flash(el: HTMLElement): void {
    const previousOutline = el.style.outline;
    const previousOffset = el.style.outlineOffset;
    el.style.outline = FLASH_OUTLINE;
    el.style.outlineOffset = '2px';
    setTimeout(() => {
      el.style.outline = previousOutline;
      el.style.outlineOffset = previousOffset;
    }, this.timing.flashMs);
  }

  private typingDelay(): number {
    const { typingMinMs, typingMaxMs } = this.timing;
    return typingMinMs + Math.random() * Math.max(0, typingMaxMs - typingMinMs);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
