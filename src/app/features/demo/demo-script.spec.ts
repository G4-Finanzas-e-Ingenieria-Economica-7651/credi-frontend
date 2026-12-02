/**
 * Integrity checks for the presenter script, its autofill automation and the glossary so edits
 * cannot break the console or the driver.
 */
import { DEMO_AUTOMATION } from './demo-automation';
import { DEMO_GLOSSARY } from './demo-glossary';
import { DEMO_SCRIPT } from './demo-script';
import { DemoWindow } from './demo-script.model';

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const WINDOWS: readonly DemoWindow[] = ['preparacion', 'tienda', 'cliente', 'admin'];
/** Commit buttons that only the presenter may press. */
const COMMIT_TESTID = /(submit|save|confirm|generate|settle|recalculate|calculate|pdf|print)/;

function isFilled(value: string | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

function countSentences(value: string): number {
  return value.match(/[.!?](?=\s|$)/g)?.length ?? 0;
}

describe('DEMO_SCRIPT integrity', () => {
  it('should contain at least one step', () => {
    expect(DEMO_SCRIPT.length).toBeGreaterThan(0);
  });

  it('should use unique kebab-case step ids', () => {
    const ids = DEMO_SCRIPT.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    ids.forEach((id) => expect(KEBAB_CASE.test(id)).withContext(`id "${id}"`).toBeTrue());
  });

  it('should have 12 main steps totaling 10.0 minutes plus preparation and 4 extra steps', () => {
    const prep = DEMO_SCRIPT.filter((s) => s.window === 'preparacion');
    const main = DEMO_SCRIPT.filter((s) => s.window !== 'preparacion' && !s.extraOnly);
    const extra = DEMO_SCRIPT.filter((s) => !!s.extraOnly);
    expect(prep.length).toBe(1);
    expect(main.length).toBe(12);
    expect(extra.length).toBe(4);
    const totalMinutes = main.reduce((sum, s) => sum + s.minutes, 0);
    expect(totalMinutes).toBeCloseTo(10.0, 2);
  });

  DEMO_SCRIPT.forEach((step, index) => {
    describe(`step ${index} (${step.id})`, () => {
      it('should have non-empty section, title and say', () => {
        expect(isFilled(step.section)).withContext('section').toBeTrue();
        expect(isFilled(step.title)).withContext('title').toBeTrue();
        expect(isFilled(step.say)).withContext('say').toBeTrue();
        expect(countSentences(step.say)).withContext('intro').toBeGreaterThanOrEqual(2);
        expect(countSentences(step.say)).withContext('intro').toBeLessThanOrEqual(3);
      });

      it('should have a positive duration and a known window', () => {
        expect(step.minutes).toBeGreaterThan(0);
        expect(WINDOWS).toContain(step.window);
      });

      it('should have non-blank show items when present', () => {
        step.show.forEach((s) => expect(isFilled(s)).withContext('show item').toBeTrue());
      });

      it('should have unique kebab-case action ids with non-empty text', () => {
        expect(step.actions.length).withContext('actions').toBeGreaterThan(0);
        const ids = step.actions.map((a) => a.id);
        expect(new Set(ids).size).withContext('unique action ids').toBe(ids.length);
        step.actions.forEach((a) => {
          expect(KEBAB_CASE.test(a.id)).withContext(`action id "${a.id}"`).toBeTrue();
          expect(isFilled(a.do)).withContext(`${a.id}.do`).toBeTrue();
          const sentences = countSentences(a.say ?? '');
          expect(sentences).withContext(`${a.id}.say`).toBeGreaterThanOrEqual(2);
          expect(sentences).withContext(`${a.id}.say`).toBeLessThanOrEqual(4);
          if (a.press !== undefined) {
            expect(isFilled(a.press)).withContext(`${a.id}.press`).toBeTrue();
          }
          expect(a.show).withContext(`${a.id}.show must be explicit`).toBeDefined();
          (a.show ?? []).forEach((s) => expect(isFilled(s)).withContext(`${a.id}.show`).toBeTrue());
          (a.fields ?? []).forEach((f) => {
            expect(isFilled(f.label)).withContext(`${a.id} field label`).toBeTrue();
            expect(isFilled(f.value)).withContext(`${a.id} field value`).toBeTrue();
          });
        });
      });

      it('should use an absolute route when present', () => {
        if (step.route !== undefined) {
          expect(step.route.startsWith('/')).withContext(step.route).toBeTrue();
        }
      });

      it('should have complete login data and filled questions when present', () => {
        if (step.login) {
          expect(isFilled(step.login.profile)).toBeTrue();
          expect(isFilled(step.login.user)).toBeTrue();
          expect(isFilled(step.login.password)).toBeTrue();
        }
        (step.ifAsked ?? []).forEach((qa) => {
          expect(isFilled(qa.q)).withContext('question').toBeTrue();
          expect(isFilled(qa.a)).withContext('answer').toBeTrue();
        });
        (step.covers ?? []).forEach((c) => expect(isFilled(c)).toBeTrue());
      });
    });
  });
});

describe('DEMO_AUTOMATION integrity', () => {
  const scriptKeys = new Set(
    DEMO_SCRIPT.flatMap((step) => step.actions.map((action) => `${step.id}.${action.id}`)),
  );

  it('should only reference actions that exist in the script', () => {
    Object.keys(DEMO_AUTOMATION).forEach((key) =>
      expect(scriptKeys.has(key)).withContext(`automation key "${key}"`).toBeTrue(),
    );
  });

  it('should automate every action that has fields', () => {
    DEMO_SCRIPT.forEach((step) =>
      step.actions
        .filter((a) => (a.fields ?? []).length > 0)
        .forEach((action) => {
          const key = `${step.id}.${action.id}`;
          const ops = DEMO_AUTOMATION[key] ?? [];
          const automatedFields = ops.flatMap((op) => ('field' in op && op.field ? [op.field] : []));
          action.fields?.forEach(({ label }) => {
            expect(automatedFields).withContext(`${key}: ${label}`).toContain(label);
          });
        }),
    );
  });

  it('should navigate only on a screen-opening action within each step', () => {
    for (const step of DEMO_SCRIPT) {
      let previousRoute: string | undefined;
      for (const action of step.actions) {
        const key = `${step.id}.${action.id}`;
        const ops = DEMO_AUTOMATION[key] ?? [];
        const navigation = ops.filter((op) => op.op === 'navigate');
        expect(navigation.length).withContext(key).toBeLessThanOrEqual(1);
        if (navigation.length === 0) {
          continue;
        }
        const route = navigation[0].url.split('?')[0];
        expect(route === previousRoute).withContext(`${key} revisits ${route}`).toBeFalse();
        expect(ops.map((op) => op.op)).withContext(key).toEqual(['navigate', 'waitFor']);
        expect(action.fields ?? []).withContext(key).toEqual([]);
        previousRoute = route;
      }
    }
  });

  it('should continue on the existing screen at in-place step boundaries', () => {
    const continuations = [
      'paso-10.elena',
      'paso-12.login',
    ];
    for (const key of continuations) {
      expect((DEMO_AUTOMATION[key] ?? []).some((op) => op.op === 'navigate')).withContext(key).toBeFalse();
    }
  });

  it('should not automate the preparation window', () => {
    DEMO_SCRIPT.filter((s) => s.window === 'preparacion').forEach((step) =>
      step.actions.forEach((a) =>
        expect(DEMO_AUTOMATION[`${step.id}.${a.id}`]).withContext(a.id).toBeUndefined(),
      ),
    );
  });

  it('should have well-formed ops that only fill known fields and never click commit buttons', () => {
    DEMO_SCRIPT.forEach((step) =>
      step.actions.forEach((action) => {
        const key = `${step.id}.${action.id}`;
        const ops = DEMO_AUTOMATION[key];
        if (!ops) {
          return;
        }
        expect(ops.length).withContext(key).toBeGreaterThan(0);
        const labels = new Set((action.fields ?? []).map((f) => f.label));
        ops.forEach((op) => {
          if (op.op === 'navigate') {
            expect(op.url.startsWith('/')).withContext(`${key} navigate ${op.url}`).toBeTrue();
          }
          if ('testid' in op) {
            expect(isFilled(op.testid)).withContext(`${key} testid`).toBeTrue();
          }
          if ('field' in op && op.field !== undefined) {
            expect(labels.has(op.field)).withContext(`${key} field "${op.field}"`).toBeTrue();
          }
          if (op.op === 'click') {
            expect(COMMIT_TESTID.test(op.testid)).withContext(`${key} clicks ${op.testid}`).toBeFalse();
          }
          if (op.op === 'fill' || op.op === 'select') {
            expect(isFilled(op.value)).withContext(`${key} value`).toBeTrue();
          }
        });
      }),
    );
  });

  it('should keep Recordar sesión unchecked in every login automation', () => {
    ['paso-01.credenciales', 'paso-08.credenciales', 'paso-12.login'].forEach((key) => {
      const ops = DEMO_AUTOMATION[key];
      expect(ops).withContext(key).toBeDefined();
      expect(ops.some((o) => o.op === 'check' && o.testid === 'login-remember-checkbox' && !o.checked))
        .withContext(key)
        .toBeTrue();
    });
  });

  it('should verify that both credentials survive every login action', () => {
    for (const key of ['paso-01.credenciales', 'paso-08.credenciales', 'paso-12.login']) {
      const verifiedFields = DEMO_AUTOMATION[key].flatMap((op) =>
        op.op === 'fill' && op.verify ? [op.testid] : [],
      );
      expect(verifiedFields).withContext(key).toEqual(['login-identifier-input', 'login-password-input']);
    }
  });
});

describe('DEMO_GLOSSARY integrity', () => {
  it('should have unique terms with a definition', () => {
    const terms = DEMO_GLOSSARY.map((t) => t.term.trim().toLowerCase());
    expect(new Set(terms).size).toBe(terms.length);
    DEMO_GLOSSARY.forEach((t) => {
      expect(isFilled(t.term)).toBeTrue();
      expect(isFilled(t.definition)).withContext(t.term).toBeTrue();
      if (t.example !== undefined) {
        expect(isFilled(t.example)).withContext(`${t.term} example`).toBeTrue();
      }
    });
  });
});
