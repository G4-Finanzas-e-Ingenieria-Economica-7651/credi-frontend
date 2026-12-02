/**
 * Integrity checks for the presenter script so edits to DEMO_SCRIPT cannot break the console.
 */
import { DEMO_SCRIPT } from './demo-script';
import { DemoWindow } from './demo-script.model';

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const WINDOWS: readonly DemoWindow[] = ['preparacion', 'tienda', 'cliente', 'admin'];

function isFilled(value: string): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

describe('DEMO_SCRIPT integrity', () => {
  it('should contain at least one step', () => {
    expect(DEMO_SCRIPT.length).toBeGreaterThan(0);
  });

  it('should use unique kebab-case ids', () => {
    const ids = DEMO_SCRIPT.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    ids.forEach((id) => expect(KEBAB_CASE.test(id)).withContext(`id "${id}"`).toBeTrue());
  });

  DEMO_SCRIPT.forEach((step, index) => {
    describe(`step ${index} (${step.id})`, () => {
      it('should have non-empty section, title and say', () => {
        expect(isFilled(step.section)).withContext('section').toBeTrue();
        expect(isFilled(step.title)).withContext('title').toBeTrue();
        expect(isFilled(step.say)).withContext('say').toBeTrue();
      });

      it('should have non-empty actions and show lists with filled entries', () => {
        expect(step.actions.length).withContext('actions').toBeGreaterThan(0);
        expect(step.show.length).withContext('show').toBeGreaterThan(0);
        step.actions.forEach((a) => expect(isFilled(a)).withContext('action').toBeTrue());
        step.show.forEach((s) => expect(isFilled(s)).withContext('show item').toBeTrue());
      });

      it('should have positive suggested minutes and a known window', () => {
        expect(step.minutes).toBeGreaterThan(0);
        expect(WINDOWS).toContain(step.window);
      });

      it('should use an absolute route when present', () => {
        if (step.route !== undefined) {
          expect(step.route.startsWith('/')).withContext(step.route).toBeTrue();
        }
      });

      it('should have complete login data and filled optional lists when present', () => {
        if (step.login) {
          expect(isFilled(step.login.profile)).toBeTrue();
          expect(isFilled(step.login.user)).toBeTrue();
          expect(isFilled(step.login.password)).toBeTrue();
        }
        (step.ifAsked ?? []).forEach((a) => expect(isFilled(a)).toBeTrue());
        (step.covers ?? []).forEach((c) => expect(isFilled(c)).toBeTrue());
      });
    });
  });
});
