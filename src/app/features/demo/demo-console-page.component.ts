import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  inject,
  InjectionToken,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { normalizeDemoText } from '../../core/demo/demo-op-runner';
import { DemoOp, DemoTabState, opsRequireGuest } from '../../core/demo/demo-protocol';
import { extractErrorMessage, formatDateDDMMYYYY } from '../../core/utils/format.util';
import { syncNativeDialogOpen } from '../../shared/utils/dialog.util';
import {
  DemoApiService,
  demoCheckpointName,
  DemoCheckpoint,
  DemoRestoreResult,
  DemoStatus,
} from './demo-api.service';
import { DEMO_AUTOMATION } from './demo-automation';
import { DEMO_GLOSSARY } from './demo-glossary';
import { DemoRemoteService } from './demo-remote.service';
import { DEMO_SCRIPT } from './demo-script';
import { DemoField, DemoStep, DemoTerm, DemoWindow } from './demo-script.model';
import { DemoSyncService } from './demo-sync.service';

/** Steps rendered by the console; overridable in tests. */
export const DEMO_STEPS = new InjectionToken<readonly DemoStep[]>('DEMO_STEPS', {
  providedIn: 'root',
  factory: () => DEMO_SCRIPT,
});

/** Automation ops by `<stepId>.<actionId>`; overridable in tests. */
export const DEMO_AUTOMATION_MAP = new InjectionToken<Readonly<Record<string, readonly DemoOp[]>>>(
  'DEMO_AUTOMATION_MAP',
  { providedIn: 'root', factory: () => DEMO_AUTOMATION },
);

/** Glossary searched from the console; overridable in tests. */
export const DEMO_GLOSSARY_TERMS = new InjectionToken<readonly DemoTerm[]>('DEMO_GLOSSARY_TERMS', {
  providedIn: 'root',
  factory: () => DEMO_GLOSSARY,
});

/** localStorage key remembering the current step index. */
export const DEMO_STEP_STORAGE_KEY = 'credi_demo_step';

/** localStorage key remembering the current action index inside the step. */
export const DEMO_ACTION_STORAGE_KEY = 'credi_demo_action';

/** Interval between health pings that keep the Render instance awake. */
export const DEMO_HEALTH_INTERVAL_MS = 30_000;

type ServerState = 'ready' | 'waking' | 'offline';
type KeyState = 'none' | 'checking' | 'valid' | 'invalid' | 'disabled' | 'throttled' | 'error';
type ViewMode = 'paso' | 'guion';
type ToastKind = 'ok' | 'warn';
type DemoErrorKind = 'invalid' | 'disabled' | 'notfound' | 'throttled' | 'other';
type AutofillKind = 'manual' | 'ready' | 'running' | 'ok' | 'wrong-tab' | 'error' | 'no-app';

interface ConfirmRequest {
  kind: 'repeat' | 'reset';
  title: string;
  message: string;
  acceptLabel: string;
}

interface ToastMessage {
  kind: ToastKind;
  text: string;
}

interface StepGroup {
  section: string;
  items: { step: DemoStep; index: number }[];
}

interface AutofillView {
  kind: AutofillKind;
  text: string;
  manualFields: readonly DemoField[];
}

const WINDOW_LABELS: Record<DemoWindow, string> = {
  preparacion: 'Preparación',
  tienda: 'Tienda',
  cliente: 'María',
  admin: 'Admin',
};

const WINDOW_CLASSES: Record<DemoWindow, string> = {
  preparacion: 'bg-slate-200 text-slate-900',
  tienda: 'bg-emerald-soft text-emerald',
  cliente: 'bg-indigo-100 text-indigo-900',
  admin: 'bg-amber-100 text-amber-900',
};

const AUTOFILL_CLASSES: Record<AutofillKind, string> = {
  manual: 'bg-slate-100 text-slate-900',
  ready: 'bg-slate-100 text-slate-900',
  running: 'bg-amber-100 text-amber-900',
  ok: 'bg-emerald-soft text-emerald',
  'wrong-tab': 'bg-amber-100 text-amber-900',
  error: 'bg-red-100 text-red-900',
  'no-app': 'bg-red-100 text-red-900',
};

const MAX_GLOSSARY_RESULTS = 12;

/**
 * Hidden presenter console (/demo): step-by-step live demo script with restore points and
 * autofill of the visible app tab. Meant for the presenter's second screen, never the shared one.
 */
@Component({
  selector: 'app-demo-console-page',
  standalone: true,
  template: `
    <div class="h-dvh flex flex-col bg-paper text-ink print:h-auto print:block print:bg-white">
      <header
        class="shrink-0 bg-white border-b border-border px-3 py-1.5 print:hidden"
        data-testid="demo-header"
      >
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h1 class="text-base font-extrabold mr-2">Credi · Guion</h1>

          <button
            type="button"
            (click)="openKeyDialog()"
            data-testid="demo-key-btn"
            class="min-h-[40px] px-3 rounded-[10px] border text-sm font-semibold"
            [class]="keyButtonClass()"
          >
            Clave demo: {{ keyStateLabel() }}
          </button>

          @if (status(); as st) {
            <p class="text-xs text-slate" data-testid="demo-status-line">
              {{ st.counts.clients }} clientes · {{ st.counts.purchases }} compras ·
              {{ st.counts.payments }} pagos
            </p>
          }

          @if (keyMessage(); as msg) {
            <p class="text-xs font-semibold text-red-800" role="alert" data-testid="demo-key-message">
              {{ msg }}
            </p>
          }

          <div class="ml-auto flex items-center gap-2">
            <button
              type="button"
              (click)="resetTimer()"
              data-testid="demo-timer"
              class="min-h-[40px] min-w-[44px] px-2 rounded-[10px] text-xs font-mono tabular-nums text-slate hover:bg-slate-100"
              title="Tiempo total. Toca para reiniciar."
              [attr.aria-label]="'Tiempo total ' + elapsedLabel() + '. Tocar para reiniciar.'"
            >
              {{ elapsedLabel() }}
            </button>
            <button
              type="button"
              (click)="listOpen.set(true)"
              data-testid="demo-list-btn"
              class="lg:hidden min-h-[40px] px-3 rounded-[10px] border border-border bg-white text-sm font-semibold hover:bg-slate-50"
            >
              Pasos
            </button>
            <button
              type="button"
              (click)="toggleView()"
              data-testid="demo-view-toggle"
              [attr.aria-pressed]="view() === 'guion'"
              class="min-h-[40px] px-3 rounded-[10px] border border-border text-sm font-semibold"
              [class]="view() === 'guion' ? 'bg-emerald text-white' : 'bg-white hover:bg-slate-50'"
            >
              Ver guion completo
            </button>
          </div>
        </div>
      </header>

      <main class="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden print:overflow-visible">
        @if (view() === 'paso') {
          <div
            class="lg:h-full grid grid-cols-1 lg:grid-cols-[16rem_minmax(0,1fr)_minmax(0,1.1fr)] gap-3 p-3 print:hidden"
          >
            <!-- Left: step list grouped by section -->
            <aside
              [class]="
                listOpen()
                  ? 'fixed inset-0 z-40 flex flex-col bg-white lg:static lg:z-auto lg:rounded-card lg:border lg:border-border'
                  : 'hidden lg:flex flex-col bg-white rounded-card border border-border'
              "
              class="min-h-0"
              aria-label="Lista de pasos"
              data-testid="demo-list-panel"
            >
              <div class="shrink-0 flex items-center justify-between gap-2 px-3 py-2 border-b border-border">
                <h2 class="text-sm font-extrabold">Pasos</h2>
                <span class="text-xs font-semibold text-slate tabular-nums" data-testid="demo-progress-text">
                  {{ index() + 1 }}/{{ steps.length }}
                </span>
                <button
                  type="button"
                  (click)="listOpen.set(false)"
                  data-testid="demo-list-close"
                  class="lg:hidden min-h-[40px] px-3 rounded-[10px] text-sm font-semibold hover:bg-slate-100"
                >
                  Cerrar
                </button>
              </div>
              <div class="shrink-0 h-1.5 bg-slate-100" aria-hidden="true">
                <div
                  class="h-full bg-emerald transition-all"
                  [style.width.%]="progressPercent()"
                  data-testid="demo-progress"
                ></div>
              </div>
              <ol class="flex-1 min-h-0 overflow-y-auto">
                @for (group of groups(); track group.items[0].index) {
                  <li>
                    <p class="sticky top-0 bg-slate-50 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-slate border-b border-border">
                      {{ group.section }}
                    </p>
                    <ol>
                      @for (item of group.items; track item.index) {
                        <li>
                          <button
                            type="button"
                            (click)="jump(item.index)"
                            [attr.data-testid]="'demo-list-item-' + item.index"
                            [attr.aria-current]="item.index === index() ? 'step' : null"
                            class="w-full min-h-[40px] text-left px-3 py-1.5 flex items-center gap-2 border-b border-border hover:bg-slate-50"
                            [class.bg-emerald-soft]="item.index === index()"
                            [class.opacity-60]="item.index < index()"
                          >
                            <span class="w-6 text-[11px] font-mono text-slate shrink-0">
                              {{ item.index < index() ? '✓' : item.index }}
                            </span>
                            <span
                              class="flex-1 text-[13px] leading-snug"
                              [class.font-extrabold]="item.index === index()"
                              [class.font-semibold]="item.index !== index()"
                              >{{ item.step.title }}</span
                            >
                            @if (item.step.optional) {
                              <span class="rounded-full bg-amber-100 text-amber-900 px-1.5 py-0.5 text-[10px] font-bold"
                                >Opcional</span
                              >
                            }
                            @if (hasCheckpoint(item.index)) {
                              <span
                                class="text-[10px] font-bold text-emerald"
                                [attr.data-testid]="'demo-list-saved-' + item.index"
                                title="Hay un punto de restauración"
                                >● Punto</span
                              >
                            }
                          </button>
                        </li>
                      }
                    </ol>
                  </li>
                }
              </ol>
            </aside>

            @if (step(); as s) {
              @let activeWindow = actionWindow() ?? s.window;
              <!-- Center: step, actions and autofill status -->
              <article
                class="min-h-0 lg:overflow-y-auto credi-card p-4"
                aria-label="Paso actual"
                data-testid="demo-step-card"
              >
                <div class="flex flex-wrap items-center gap-2 text-xs">
                  <span class="font-extrabold text-emerald" data-testid="demo-step-counter">
                    Paso {{ index() }} de {{ lastIndex() }}
                  </span>
                  <span class="text-slate" data-testid="demo-step-section">{{ s.section }}</span>
                  <span
                    class="rounded-full px-2.5 py-0.5 font-bold"
                    [class]="windowClass(activeWindow)"
                    data-testid="demo-step-window"
                    >{{ windowLabel(activeWindow) }}</span
                  >
                  @if (s.optional) {
                    <span
                      class="rounded-full px-2.5 py-0.5 font-bold bg-amber-100 text-amber-900"
                      data-testid="demo-step-optional"
                      >Opcional</span
                    >
                  }
                  @if (s.mutates) {
                    <span
                      class="rounded-full px-2.5 py-0.5 font-semibold border border-border text-slate"
                      data-testid="demo-step-mutates"
                      title="Este paso modifica datos"
                      >✎ Modifica datos</span
                    >
                  }
                  <span class="ml-auto text-slate" data-testid="demo-step-minutes"
                    >≈ {{ s.minutes }} min</span
                  >
                </div>

                <h2 class="mt-1.5 text-2xl font-extrabold leading-tight" data-testid="demo-step-title">
                  {{ s.title }}
                </h2>

                <div class="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <span
                    class="rounded-full px-2.5 py-0.5 text-xs font-bold"
                    [class]="tabHintClass()"
                    role="status"
                    data-testid="demo-visible-tab"
                    >{{ visibleTabText() }}</span
                  >
                  @if (s.route) {
                    <span class="text-slate">
                      Ruta:
                      <code
                        class="font-mono bg-slate-100 rounded px-1.5 py-0.5 text-ink"
                        data-testid="demo-step-route"
                        >{{ s.route }}</code
                      >
                    </span>
                  }
                </div>

                @if (s.login; as lg) {
                  <div
                    class="mt-2 rounded-[10px] border border-border bg-slate-50 px-3 py-2 text-sm"
                    data-testid="demo-step-login"
                  >
                    <p class="text-[11px] font-bold uppercase tracking-wide text-slate">
                      Ingreso · {{ lg.profile }}
                    </p>
                    <div class="flex items-center gap-2">
                      <span class="w-14 text-slate">Usuario</span>
                      <code class="font-mono font-bold break-all" data-testid="demo-login-user">{{ lg.user }}</code>
                      <button
                        type="button"
                        (click)="copy(lg.user, 'Usuario')"
                        data-testid="demo-copy-user"
                        class="ml-auto min-h-[36px] px-3 rounded-[10px] border border-border bg-white text-xs font-semibold hover:bg-slate-100"
                        aria-label="Copiar usuario"
                      >
                        Copiar
                      </button>
                    </div>
                    <div class="flex items-center gap-2">
                      <span class="w-14 text-slate">Clave</span>
                      <code class="font-mono font-bold break-all" data-testid="demo-login-password">{{
                        lg.password
                      }}</code>
                      <button
                        type="button"
                        (click)="copy(lg.password, 'Clave')"
                        data-testid="demo-copy-password"
                        class="ml-auto min-h-[36px] px-3 rounded-[10px] border border-border bg-white text-xs font-semibold hover:bg-slate-100"
                        aria-label="Copiar clave"
                      >
                        Copiar
                      </button>
                    </div>
                  </div>
                }

                <section class="mt-3" aria-labelledby="demo-hacer">
                  <h3 id="demo-hacer" class="text-xs font-extrabold tracking-wider text-emerald">HACER</h3>
                  <ol class="mt-1 space-y-1" data-testid="demo-actions">
                    @for (action of s.actions; track action.id; let i = $index) {
                      <li>
                        <button
                          type="button"
                          (click)="goToAction(i)"
                          [attr.data-testid]="'demo-action-' + i"
                          [attr.aria-current]="i === actionIndex() ? 'step' : null"
                          class="w-full text-left rounded-[10px] border px-3 py-2 flex gap-2 items-start"
                          [class.border-emerald]="i === actionIndex()"
                          [class.bg-emerald-soft]="i === actionIndex()"
                          [class.border-border]="i !== actionIndex()"
                          [class.opacity-50]="i < actionIndex()"
                        >
                          <span
                            class="w-5 shrink-0 text-xs font-extrabold tabular-nums pt-0.5"
                            [class.text-emerald]="i === actionIndex()"
                            >{{ i < actionIndex() ? '✓' : i + 1 }}</span
                          >
                          <span
                            class="flex-1 text-[15px] leading-snug"
                            [class.font-bold]="i === actionIndex()"
                            [class.line-through]="i < actionIndex()"
                            >{{ action.do }}</span
                          >
                        </button>
                      </li>
                    }
                  </ol>
                </section>

                @if (action(); as a) {
                  <section
                    class="mt-3 rounded-[10px] border border-border bg-white p-3 space-y-2"
                    aria-label="Acción actual"
                    data-testid="demo-current-action"
                  >
                    @if (a.fields && a.fields.length > 0) {
                      <ul class="space-y-1" data-testid="demo-fields">
                        @for (f of a.fields; track $index) {
                          <li class="flex flex-wrap items-baseline gap-x-2" [attr.data-testid]="'demo-field-' + $index">
                            <span class="text-sm text-slate">{{ f.label }}</span>&ngsp;<span
                              aria-hidden="true"
                              class="text-slate"
                              >→</span
                            >&ngsp;<code class="font-mono text-base font-bold break-all">{{ f.value }}</code>
                          </li>
                        }
                      </ul>
                    }

                    @if (a.press) {
                      <p class="text-base font-extrabold" data-testid="demo-press">
                        Pulsa «{{ a.press }}»
                      </p>
                    }

                    @if (autofill(); as af) {
                      <div class="flex flex-wrap items-center gap-2">
                        <span
                          class="rounded-full px-3 py-1 text-xs font-bold"
                          [class]="autofillClass(af.kind)"
                          role="status"
                          [attr.data-autofill]="af.kind"
                          data-testid="demo-autofill-status"
                          >{{ af.text }}</span
                        >
                        @if (hasAutomation()) {
                          <button
                            type="button"
                            (click)="repeatAction()"
                            data-testid="demo-repeat-action-inline"
                            class="min-h-[36px] px-3 rounded-[10px] border border-border bg-white text-xs font-semibold hover:bg-slate-50"
                          >
                            Repetir acción
                          </button>
                        }
                      </div>
                      @if (af.manualFields.length > 0) {
                        <ul class="space-y-0.5 text-sm font-semibold text-red-900" data-testid="demo-autofill-manual">
                          @for (f of af.manualFields; track $index) {
                            <li>Llénalo a mano: {{ f.label }} → {{ f.value }}</li>
                          }
                        </ul>
                      }
                    }
                  </section>
                }

                @if (s.covers && s.covers.length > 0) {
                  <ul class="mt-3 flex flex-wrap gap-1.5" data-testid="demo-covers" aria-label="Cubre">
                    @for (c of s.covers; track $index) {
                      <li class="rounded-full bg-slate-100 text-slate-900 px-2.5 py-0.5 text-xs font-semibold">
                        {{ c }}
                      </li>
                    }
                  </ul>
                }

                <p class="mt-3 text-xs text-slate" data-testid="demo-restore-hint">{{ restoreHint() }}</p>
              </article>

              <!-- Right: DECIR, MOSTRAR, Si preguntan, Glosario -->
              <section class="min-h-0 lg:overflow-y-auto space-y-3" aria-label="Qué decir y mostrar">
                <div class="credi-card p-4">
                  <h3 class="text-xs font-extrabold tracking-wider text-emerald">DECIR</h3>
                  <blockquote
                    class="mt-1 border-l-4 border-emerald pl-3 leading-snug"
                    [class]="
                      actionIndex() > 0 && actionSay()
                        ? 'text-base text-slate'
                        : 'text-xl 2xl:text-2xl'
                    "
                    data-testid="demo-say"
                  >
                    “{{ s.say }}”
                  </blockquote>
                  @if (actionSay(); as say) {
                    <blockquote
                      class="mt-2 border-l-4 border-indigo-400 pl-3 text-xl 2xl:text-2xl font-semibold leading-snug"
                      data-testid="demo-action-say"
                    >
                      “{{ say }}”
                    </blockquote>
                  }
                </div>

                <div class="credi-card p-4" [hidden]="shownFigures().length === 0">
                  <h3 class="text-xs font-extrabold tracking-wider text-emerald">MOSTRAR</h3>
                  <ul class="mt-1 space-y-1.5" data-testid="demo-show">
                    @for (item of shownFigures(); track $index) {
                      <li class="text-2xl 2xl:text-3xl font-extrabold leading-tight tabular-nums">{{ item }}</li>
                    }
                  </ul>
                </div>

                @if (s.ifAsked && s.ifAsked.length > 0) {
                  <div class="credi-card p-3" data-testid="demo-if-asked">
                    <h3 class="text-xs font-extrabold tracking-wider text-emerald">SI PREGUNTAN</h3>
                    <div class="mt-1 space-y-1">
                      @for (qa of s.ifAsked; track $index) {
                        <details class="rounded-[10px] border border-border" [attr.data-testid]="'demo-qa-' + $index">
                          <summary class="min-h-[40px] px-3 py-2 cursor-pointer text-sm font-bold">
                            {{ qa.q }}
                          </summary>
                          <p class="px-3 pb-3 text-base leading-snug">{{ qa.a }}</p>
                        </details>
                      }
                    </div>
                  </div>
                }

                <div class="credi-card p-3" data-testid="demo-glossary">
                  <label for="demo-glossary-search" class="text-xs font-extrabold tracking-wider text-emerald">
                    GLOSARIO
                  </label>
                  <input
                    id="demo-glossary-search"
                    type="search"
                    class="credi-input mt-1"
                    placeholder="Buscar término"
                    autocomplete="off"
                    [value]="glossaryQuery()"
                    (input)="onGlossaryInput($event)"
                    data-testid="demo-glossary-search"
                  />
                  <ul class="mt-2 space-y-2" data-testid="demo-glossary-results">
                    @for (term of glossaryResults(); track term.term) {
                      <li class="rounded-[10px] bg-slate-50 px-3 py-2">
                        <p class="text-sm font-extrabold">{{ term.term }}</p>
                        <p class="text-base leading-snug">{{ term.definition }}</p>
                        @if (term.example) {
                          <p class="mt-0.5 text-sm text-slate">Ej.: {{ term.example }}</p>
                        }
                      </li>
                    } @empty {
                      <li class="text-sm text-slate" data-testid="demo-glossary-empty">Sin resultados.</li>
                    }
                  </ul>
                </div>
              </section>
            } @else {
              <p class="credi-card p-4 text-sm lg:col-span-2" data-testid="demo-empty">
                No hay pasos en el guion.
              </p>
            }
          </div>
        } @else {
          <section class="mx-auto max-w-4xl p-3 print:p-0" aria-label="Guion completo" data-testid="demo-full-script">
            <div class="flex items-center justify-between gap-2 mb-3 print:hidden">
              <h2 class="text-lg font-extrabold">Guion completo ({{ steps.length }} pasos)</h2>
              <button
                type="button"
                (click)="printScript()"
                data-testid="demo-print-btn"
                class="min-h-[44px] px-4 rounded-[10px] bg-emerald text-white text-sm font-bold hover:bg-emerald-hover"
              >
                Imprimir
              </button>
            </div>
            <h2 class="hidden print:block text-lg font-extrabold mb-2">Credi · Guion de demo</h2>
            <ol class="space-y-3">
              @for (s of steps; track s.id; let i = $index) {
                <li
                  class="credi-card p-3 text-sm break-inside-avoid print:border-slate-400"
                  [attr.data-testid]="'demo-full-step-' + i"
                >
                  <p class="text-xs text-slate">
                    Paso {{ i }} · {{ s.section }} · {{ windowLabel(s.window) }}
                    @if (s.optional) {
                      · <strong>Opcional</strong>
                    }
                    @if (s.mutates) {
                      · ✎ Modifica datos
                    }
                    · ≈ {{ s.minutes }} min
                  </p>
                  <h3 class="text-base font-extrabold">{{ s.title }}</h3>
                  @if (s.route) {
                    <p class="text-xs text-slate">Ruta: <code class="font-mono">{{ s.route }}</code></p>
                  }
                  @if (s.login; as lg) {
                    <p class="text-xs text-slate">
                      Ingreso ({{ lg.profile }}): <code class="font-mono">{{ lg.user }}</code> ·
                      <code class="font-mono">{{ lg.password }}</code>
                    </p>
                  }
                  <p class="mt-1 text-xs font-extrabold text-emerald">DECIR</p>
                  <p class="italic">“{{ s.say }}”</p>
                  <p class="mt-1 text-xs font-extrabold text-emerald">HACER</p>
                  <ol class="list-decimal pl-5 space-y-1">
                    @for (a of s.actions; track a.id) {
                      <li>
                        {{ a.do }}
                        @if (a.fields && a.fields.length > 0) {
                          <ul class="pl-3">
                            @for (f of a.fields; track $index) {
                              <li>
                                <span class="text-slate">{{ f.label }} →</span>&ngsp;<code
                                  class="font-mono font-bold"
                                  >{{ f.value }}</code
                                >
                              </li>
                            }
                          </ul>
                        }
                        @if (a.press) {
                          <p class="font-bold">Pulsa «{{ a.press }}»</p>
                        }
                        @if (a.say) {
                          <p class="italic">Decir: “{{ a.say }}”</p>
                        }
                        @if (a.show && a.show.length > 0) {
                          <ul class="list-disc pl-5 font-bold">
                            @for (item of a.show; track $index) {
                              <li>{{ item }}</li>
                            }
                          </ul>
                        }
                      </li>
                    }
                  </ol>
                  <p class="mt-1 text-xs font-extrabold text-emerald">MOSTRAR</p>
                  <ul class="list-disc pl-5 font-bold">
                    @for (item of s.show; track $index) {
                      <li>{{ item }}</li>
                    }
                  </ul>
                  @if (s.ifAsked && s.ifAsked.length > 0) {
                    <p class="mt-1 text-xs font-extrabold text-emerald">SI PREGUNTAN</p>
                    <ul class="space-y-1">
                      @for (qa of s.ifAsked; track $index) {
                        <li>
                          <strong>{{ qa.q }}</strong>
                          <span> → {{ qa.a }}</span>
                        </li>
                      }
                    </ul>
                  }
                  @if (s.covers && s.covers.length > 0) {
                    <p class="mt-1 text-xs text-slate">Cubre: {{ s.covers.join(' · ') }}</p>
                  }
                </li>
              }
            </ol>
          </section>
        }
      </main>

      @if (view() === 'paso') {
        <nav
          class="shrink-0 bg-white border-t border-border px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] print:hidden"
          aria-label="Navegación del guion"
        >
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              (click)="prev()"
              [disabled]="!canPrev()"
              data-testid="demo-prev-btn"
              class="min-h-[56px] px-5 rounded-[12px] border border-border bg-white text-base font-extrabold hover:bg-slate-50 disabled:opacity-40"
            >
              <span aria-hidden="true">◀</span> Anterior
            </button>
            <button
              type="button"
              (click)="next()"
              [disabled]="!canNext()"
              data-testid="demo-next-btn"
              class="min-h-[56px] min-w-[12rem] flex-1 max-w-sm rounded-[12px] bg-emerald text-white text-xl font-extrabold hover:bg-emerald-hover disabled:opacity-40"
            >
              Siguiente <span aria-hidden="true">▶</span>
            </button>
            <button
              type="button"
              (click)="repeatAction()"
              [disabled]="!hasAutomation()"
              data-testid="demo-repeat-action-btn"
              class="min-h-[48px] px-3 rounded-[10px] border border-border bg-white text-sm font-bold hover:bg-slate-50 disabled:opacity-50"
            >
              Repetir acción
            </button>
            <button
              type="button"
              (click)="askRepeat()"
              [disabled]="!canRepeat()"
              data-testid="demo-repeat-btn"
              class="min-h-[48px] px-3 rounded-[10px] border border-border bg-white text-sm font-bold hover:bg-slate-50 disabled:opacity-50"
            >
              ↺ Repetir este paso
            </button>
            <button
              type="button"
              (click)="askReset()"
              [disabled]="!hasValidKey()"
              data-testid="demo-reset-btn"
              class="min-h-[48px] px-3 rounded-[10px] border border-red-300 bg-white text-sm font-bold text-red-800 hover:bg-red-50 disabled:opacity-50"
            >
              Reiniciar demo
            </button>

            <div class="ml-auto flex flex-wrap items-center gap-2">
              <span
                class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
                [class]="serverPillClass()"
                role="status"
                data-testid="demo-server-pill"
              >
                <span class="inline-block w-2 h-2 rounded-full bg-current" aria-hidden="true"></span>
                {{ serverLabel() }}
              </span>
              @if (serverState() !== 'ready') {
                <button
                  type="button"
                  (click)="wakeServer()"
                  [disabled]="serverState() === 'waking'"
                  data-testid="demo-wake-btn"
                  class="min-h-[40px] px-3 rounded-[10px] border border-border bg-white text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
                >
                  Despertar servidor
                </button>
              }
              @if (status(); as st) {
                <p class="text-sm font-bold tabular-nums" data-testid="demo-system-clock" title="Fecha y hora del sistema">
                  <span data-testid="demo-system-date">{{ formatDate(st.systemDate) }}</span>
                  @if (formatTime(st.systemDateTime); as time) {
                    <span class="text-slate" data-testid="demo-system-time"> · {{ time }}</span>
                  }
                </p>
              }
            </div>
          </div>
          <p class="mt-1 text-[11px] text-muted hidden lg:block">
            Teclas: → · Espacio · AvPág = siguiente · ← · RePág = anterior
          </p>
        </nav>
      }

      @if (toast(); as t) {
        <div
          class="fixed left-1/2 -translate-x-1/2 bottom-28 z-50 max-w-[92vw] rounded-[10px] px-4 py-2 text-sm font-semibold shadow-lg print:hidden"
          [class]="t.kind === 'ok' ? 'bg-emerald text-white' : 'bg-amber-100 text-amber-900 border border-amber-300'"
          role="status"
          aria-live="polite"
          data-testid="demo-toast"
        >
          {{ t.text }}
        </div>
      }

      <dialog
        #confirmDialog
        class="credi-card p-0 w-[min(92vw,28rem)] shadow-xl"
        aria-labelledby="demo-confirm-title"
        (close)="onConfirmClosed()"
        data-testid="demo-confirm-dialog"
      >
        @if (confirmRequest(); as c) {
          <div class="p-5">
            <h2 id="demo-confirm-title" class="text-lg font-extrabold">{{ c.title }}</h2>
            <p class="mt-2 text-sm" data-testid="demo-confirm-message">{{ c.message }}</p>
            <div class="mt-4 flex justify-end gap-2">
              <button
                type="button"
                (click)="cancelConfirm()"
                data-testid="demo-confirm-cancel"
                data-dialog-autofocus
                class="min-h-[44px] px-4 rounded-[10px] border border-border bg-white text-sm font-semibold hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                (click)="acceptConfirm()"
                data-testid="demo-confirm-accept"
                class="min-h-[44px] px-4 rounded-[10px] bg-red-800 text-white text-sm font-bold hover:bg-red-900"
              >
                {{ c.acceptLabel }}
              </button>
            </div>
          </div>
        }
      </dialog>

      <dialog
        #keyDialog
        class="credi-card p-0 w-[min(92vw,26rem)] shadow-xl"
        aria-labelledby="demo-key-title"
        (close)="keyDialogOpen.set(false)"
        data-testid="demo-key-dialog"
      >
        <form class="p-5" (submit)="saveKey($event)">
          <h2 id="demo-key-title" class="text-lg font-extrabold">Clave demo</h2>
          <label for="demo-key-input" class="mt-2 block text-sm text-slate"
            >Se guarda solo en este navegador.</label
          >
          <input
            id="demo-key-input"
            type="password"
            autocomplete="off"
            class="credi-input mt-2"
            [value]="keyInput()"
            (input)="onKeyInput($event)"
            data-testid="demo-key-input"
          />
          <div class="mt-4 flex flex-wrap justify-end gap-2">
            @if (apiKey()) {
              <button
                type="button"
                (click)="removeKey()"
                data-testid="demo-key-remove"
                class="min-h-[44px] px-4 rounded-[10px] border border-red-300 bg-white text-sm font-semibold text-red-800 hover:bg-red-50"
              >
                Quitar
              </button>
            }
            <button
              type="button"
              (click)="keyDialogOpen.set(false)"
              data-testid="demo-key-cancel"
              class="min-h-[44px] px-4 rounded-[10px] border border-border bg-white text-sm font-semibold hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-testid="demo-key-save"
              class="min-h-[44px] px-4 rounded-[10px] bg-emerald text-white text-sm font-bold hover:bg-emerald-hover"
            >
              Guardar y validar
            </button>
          </div>
        </form>
      </dialog>

      @if (restoring()) {
        <div
          class="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/70 text-white print:hidden"
          role="alert"
          aria-live="assertive"
          data-testid="demo-restoring"
        >
          <span
            class="inline-block w-10 h-10 rounded-full border-4 border-white border-t-transparent animate-spin"
            aria-hidden="true"
          ></span>
          <p class="text-lg font-extrabold">Restaurando…</p>
        </div>
      }
    </div>
  `,
})
export class DemoConsolePageComponent implements OnInit, OnDestroy {
  private readonly api = inject(DemoApiService);
  private readonly sync = inject(DemoSyncService);
  private readonly remote = inject(DemoRemoteService);
  private readonly automation = inject(DEMO_AUTOMATION_MAP);
  private readonly glossary = inject(DEMO_GLOSSARY_TERMS);
  protected readonly steps = inject(DEMO_STEPS);

  private readonly confirmDialog = viewChild<ElementRef<HTMLDialogElement>>('confirmDialog');
  private readonly keyDialog = viewChild<ElementRef<HTMLDialogElement>>('keyDialog');

  protected readonly index = signal(this.readStoredIndex());
  protected readonly actionIndex = signal(this.readStoredActionIndex());
  protected readonly view = signal<ViewMode>('paso');
  protected readonly listOpen = signal(false);
  protected readonly serverState = signal<ServerState>('waking');
  protected readonly keyState = signal<KeyState>(this.api.key() ? 'checking' : 'none');
  protected readonly keyMessage = signal<string | null>(null);
  protected readonly status = signal<DemoStatus | null>(null);
  protected readonly toast = signal<ToastMessage | null>(null);
  protected readonly restoring = signal(false);
  protected readonly confirmRequest = signal<ConfirmRequest | null>(null);
  protected readonly keyDialogOpen = signal(false);
  protected readonly keyInput = signal('');
  protected readonly elapsedSeconds = signal(0);
  protected readonly glossaryQuery = signal('');
  protected readonly apiKey = this.api.key;

  protected readonly lastIndex = computed(() => Math.max(0, this.steps.length - 1));
  protected readonly step = computed<DemoStep | null>(() => this.steps[this.index()] ?? null);
  protected readonly action = computed(() => this.step()?.actions[this.actionIndex()] ?? null);
  protected readonly actionWindow = computed(() => this.action()?.window ?? this.step()?.window);
  protected readonly actionSay = computed(() => this.action()?.say ?? null);
  protected readonly shownFigures = computed<readonly string[]>(() => this.action()?.show ?? this.step()?.show ?? []);
  protected readonly automationKey = computed(() => {
    const step = this.step();
    const action = this.action();
    return step && action ? `${step.id}.${action.id}` : null;
  });
  protected readonly hasAutomation = computed(() => {
    const key = this.automationKey();
    return key !== null && this.actionWindow() !== 'preparacion' && this.automation[key] !== undefined;
  });
  protected readonly canNext = computed(() => {
    const step = this.step();
    if (!step) {
      return false;
    }
    return this.actionIndex() < step.actions.length - 1 || this.index() < this.lastIndex();
  });
  protected readonly canPrev = computed(() => this.index() > 0 || this.actionIndex() > 0);
  protected readonly progressPercent = computed(() =>
    this.steps.length === 0 ? 0 : Math.round(((this.index() + 1) / this.steps.length) * 100),
  );
  protected readonly groups = computed<StepGroup[]>(() => {
    const result: StepGroup[] = [];
    this.steps.forEach((step, index) => {
      const last = result[result.length - 1];
      if (last && last.section === step.section) {
        last.items.push({ step, index });
      } else {
        result.push({ section: step.section, items: [{ step, index }] });
      }
    });
    return result;
  });
  protected readonly hasValidKey = computed(() => this.keyState() === 'valid');
  protected readonly checkpointNames = computed(
    () => new Set((this.status()?.checkpoints ?? []).map((c) => c.name)),
  );
  protected readonly canRepeat = computed(
    () => this.hasValidKey() && this.checkpointNames().has(demoCheckpointName(this.index())),
  );
  protected readonly restoreHint = computed(() => {
    if (!this.hasValidKey()) {
      return 'Ingresa la clave demo para habilitar la restauración.';
    }
    if (!this.canRepeat()) {
      return 'Este paso aún no tiene punto guardado (se guarda al avanzar hacia él).';
    }
    return 'Repetir este paso vuelve la base al momento en que llegaste a él.';
  });
  protected readonly serverLabel = computed(() => {
    switch (this.serverState()) {
      case 'ready':
        return 'Servidor listo';
      case 'waking':
        return 'Despertando…';
      default:
        return 'Sin conexión';
    }
  });
  protected readonly serverPillClass = computed(() => {
    switch (this.serverState()) {
      case 'ready':
        return 'bg-emerald-soft text-emerald';
      case 'waking':
        return 'bg-amber-100 text-amber-900';
      default:
        return 'bg-red-100 text-red-900';
    }
  });
  protected readonly keyStateLabel = computed(() => {
    switch (this.keyState()) {
      case 'none':
        return 'sin clave';
      case 'checking':
        return 'verificando…';
      case 'valid':
        return 'lista';
      case 'invalid':
        return 'inválida';
      case 'disabled':
        return 'deshabilitada';
      case 'throttled':
        return 'bloqueada';
      default:
        return 'sin verificar';
    }
  });
  protected readonly keyButtonClass = computed(() =>
    this.keyState() === 'valid'
      ? 'border-emerald bg-emerald-soft text-emerald'
      : 'border-amber-300 bg-amber-100 text-amber-900',
  );
  protected readonly elapsedLabel = computed(() => {
    const total = this.elapsedSeconds();
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  });

  /** Autofill status of the current action (shown under its fields). */
  protected readonly autofill = computed<AutofillView>(() => {
    const action = this.action();
    const fields = action?.fields ?? [];
    const state = this.remote.state();
    if (!this.hasAutomation()) {
      return {
        kind: 'manual',
        text: fields.length > 0 ? '✎ Escríbelo a mano' : '✎ Acción manual',
        manualFields: [],
      };
    }
    switch (state.status) {
      case 'running':
        return { kind: 'running', text: '⏳ cargando…', manualFields: [] };
      case 'ok':
        return {
          kind: 'ok',
          text: fields.length > 0 ? '✓ datos cargados' : '✓ pantalla lista',
          manualFields: [],
        };
      case 'wrong-tab':
        return { kind: 'wrong-tab', text: `⏳ ${this.wrongTabText(state.needs)}`, manualFields: [] };
      case 'no-app':
        return {
          kind: 'no-app',
          text: '✗ sin respuesta de la app (¿clave demo guardada en su navegador?)',
          manualFields: fields,
        };
      case 'error': {
        const failing = state.field ? fields.findIndex((f) => f.label === state.field) : -1;
        return {
          kind: 'error',
          text: `✗ llénalo a mano${state.detail ? ` · ${state.detail}` : ''}`,
          manualFields: failing >= 0 ? fields.slice(failing) : fields,
        };
      }
      default:
        return { kind: 'ready', text: 'Autollenado listo · «Repetir acción»', manualFields: [] };
    }
  });

  /** Tab state the current action needs: a session role, or signed out for login screens. */
  protected readonly requiredState = computed<DemoTabState | null>(() => {
    const window = this.actionWindow();
    if (!window || window === 'preparacion') {
      return null;
    }
    const key = this.automationKey();
    const ops = key ? this.automation[key] : undefined;
    return this.action()?.requiresGuest || (ops && opsRequireGuest(ops)) ? 'guest' : window;
  });

  /** Text of the chip that says which app tab is visible and whether it is the right one. */
  protected readonly visibleTabText = computed(() => {
    const tab = this.remote.visibleTab();
    const label = tab ? this.stateLabel(tab.state) : 'ninguna';
    const required = this.requiredState();
    const suffix =
      required && tab?.state !== required
        ? ` · cambia a ${required === 'guest' ? 'una pestaña sin sesión' : WINDOW_LABELS[required]}`
        : '';
    return `Pestaña visible: ${label}${suffix}`;
  });
  protected readonly tabHintClass = computed(() => {
    const required = this.requiredState();
    if (!required) {
      return 'bg-slate-100 text-slate-900';
    }
    return this.remote.visibleTab()?.state === required
      ? 'bg-emerald-soft text-emerald'
      : 'bg-amber-100 text-amber-900';
  });

  protected readonly glossaryResults = computed<readonly DemoTerm[]>(() => {
    const query = normalizeDemoText(this.glossaryQuery());
    const all = this.glossary;
    if (!query) {
      return all.slice(0, MAX_GLOSSARY_RESULTS);
    }
    return all
      .filter(
        (t) =>
          normalizeDemoText(t.term).includes(query) ||
          normalizeDemoText(t.definition).includes(query),
      )
      .slice(0, MAX_GLOSSARY_RESULTS);
  });

  private startedAt = Date.now();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private healthTimer: ReturnType<typeof setInterval> | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private healthInFlight = false;

  constructor() {
    effect(() =>
      syncNativeDialogOpen(this.confirmDialog()?.nativeElement, this.confirmRequest() !== null),
    );
    effect(() => syncNativeDialogOpen(this.keyDialog()?.nativeElement, this.keyDialogOpen()));
  }

  ngOnInit(): void {
    this.remote.start();
    this.pingHealth();
    this.healthTimer = setInterval(() => this.pingHealth(), DEMO_HEALTH_INTERVAL_MS);
    this.tickTimer = setInterval(
      () => this.elapsedSeconds.set(Math.floor((Date.now() - this.startedAt) / 1000)),
      1000,
    );
    if (this.api.key()) {
      this.validateKey();
    }
  }

  ngOnDestroy(): void {
    this.remote.stop();
    if (this.healthTimer) {
      clearInterval(this.healthTimer);
    }
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
    }
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
  }

  // ---------- Navigation ----------

  /**
   * Advances to the next action (and to the next step's first action after the last one),
   * running the autofill of the action reached. Entering a new step saves its restore point.
   */
  next(): void {
    const step = this.step();
    if (!step) {
      return;
    }
    if (this.actionIndex() < step.actions.length - 1) {
      this.setPointer(this.index(), this.actionIndex() + 1);
      this.runAutomation();
      return;
    }
    if (this.index() < this.lastIndex()) {
      const target = this.index() + 1;
      this.setPointer(target, 0);
      if (this.hasValidKey()) {
        this.saveCheckpoint(target);
      }
      this.runAutomation();
    }
  }

  /** Moves the pointer back one action (or to the previous step's last action) without automation. */
  prev(): void {
    if (this.steps.length === 0) {
      return;
    }
    this.remote.cancel();
    if (this.actionIndex() > 0) {
      this.setPointer(this.index(), this.actionIndex() - 1);
    } else if (this.index() > 0) {
      const previous = this.steps[this.index() - 1];
      this.setPointer(this.index() - 1, Math.max(0, previous.actions.length - 1));
    }
  }

  /**
   * Jumps to a step chosen from the step list (first action, no automation). Jumping forward
   * saves the target step's restore point, like entering it with "Siguiente".
   *
   * @param target Step index to show.
   */
  jump(target: number): void {
    if (this.steps.length === 0) {
      return;
    }
    const clamped = Math.min(Math.max(target, 0), this.lastIndex());
    const current = this.index();
    this.remote.cancel();
    this.setPointer(clamped, 0);
    if (clamped > current && this.hasValidKey()) {
      this.saveCheckpoint(clamped);
    }
    this.listOpen.set(false);
  }

  /** Re-runs the automation of the current action. */
  repeatAction(): void {
    this.runAutomation();
  }

  protected goToAction(actionIndex: number): void {
    this.remote.cancel();
    this.setPointer(this.index(), actionIndex);
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (event.key === 'Escape') {
      this.listOpen.set(false);
      return;
    }
    if (
      this.view() !== 'paso' ||
      this.listOpen() ||
      this.restoring() ||
      this.confirmRequest() !== null ||
      this.keyDialogOpen()
    ) {
      return;
    }
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target && this.isTextEntry(target)) {
      return;
    }
    if (event.key === 'ArrowRight' || event.key === 'PageDown') {
      event.preventDefault();
      this.next();
    } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
      event.preventDefault();
      this.prev();
    } else if (event.key === ' ' || event.code === 'Space') {
      if (target && this.isActivatable(target)) {
        return;
      }
      event.preventDefault();
      this.next();
    }
  }

  private isTextEntry(el: HTMLElement): boolean {
    return (
      el.tagName === 'INPUT' ||
      el.tagName === 'TEXTAREA' ||
      el.tagName === 'SELECT' ||
      el.isContentEditable
    );
  }

  private isActivatable(el: HTMLElement): boolean {
    return el.tagName === 'BUTTON' || el.tagName === 'A' || el.tagName === 'SUMMARY';
  }

  private runAutomation(): void {
    const window = this.actionWindow();
    const key = this.automationKey();
    if (!window || !key || !this.hasAutomation() || window === 'preparacion') {
      this.remote.cancel();
      return;
    }
    this.remote.run(key, window, this.automation[key]);
  }

  private setPointer(stepIndex: number, actionIndex: number): void {
    this.index.set(stepIndex);
    this.actionIndex.set(actionIndex);
    try {
      localStorage.setItem(DEMO_STEP_STORAGE_KEY, String(stepIndex));
      localStorage.setItem(DEMO_ACTION_STORAGE_KEY, String(actionIndex));
    } catch {
      // Position simply is not remembered.
    }
  }

  private readStoredIndex(): number {
    try {
      const raw = localStorage.getItem(DEMO_STEP_STORAGE_KEY);
      const parsed = raw === null ? 0 : Number.parseInt(raw, 10);
      if (!Number.isFinite(parsed)) {
        return 0;
      }
      return Math.min(Math.max(parsed, 0), Math.max(0, this.steps.length - 1));
    } catch {
      return 0;
    }
  }

  private readStoredActionIndex(): number {
    try {
      const raw = localStorage.getItem(DEMO_ACTION_STORAGE_KEY);
      const parsed = raw === null ? 0 : Number.parseInt(raw, 10);
      const actions = this.steps[this.readStoredIndex()]?.actions.length ?? 1;
      if (!Number.isFinite(parsed)) {
        return 0;
      }
      return Math.min(Math.max(parsed, 0), Math.max(0, actions - 1));
    } catch {
      return 0;
    }
  }

  // ---------- View ----------

  protected toggleView(): void {
    this.view.update((v) => (v === 'paso' ? 'guion' : 'paso'));
  }

  protected printScript(): void {
    window.print();
  }

  protected windowLabel(window: DemoWindow): string {
    return WINDOW_LABELS[window];
  }

  protected windowClass(window: DemoWindow): string {
    return WINDOW_CLASSES[window];
  }

  protected autofillClass(kind: AutofillKind): string {
    return AUTOFILL_CLASSES[kind];
  }

  protected formatDate(iso: string): string {
    return formatDateDDMMYYYY(iso);
  }

  protected formatTime(dateTime: string | null | undefined): string | null {
    const match = /T(\d{2}:\d{2})/.exec(dateTime ?? '');
    return match ? match[1] : null;
  }

  protected hasCheckpoint(i: number): boolean {
    return this.checkpointNames().has(demoCheckpointName(i));
  }

  protected resetTimer(): void {
    this.startedAt = Date.now();
    this.elapsedSeconds.set(0);
  }

  protected onGlossaryInput(event: Event): void {
    this.glossaryQuery.set((event.target as HTMLInputElement).value);
  }

  protected copy(text: string, label: string): void {
    const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
    if (!clipboard) {
      this.showToast('warn', 'No se pudo copiar en este navegador.', 3000);
      return;
    }
    clipboard.writeText(text).then(
      () => this.showToast('ok', `${label} copiado ✓`, 2000),
      () => this.showToast('warn', 'No se pudo copiar.', 3000),
    );
  }

  private stateLabel(state: DemoTabState): string {
    return state === 'guest' ? 'Sin sesión' : WINDOW_LABELS[state];
  }

  private wrongTabText(needs: DemoTabState | undefined): string {
    const window = this.actionWindow();
    const name = window && window !== 'preparacion' ? WINDOW_LABELS[window] : '';
    if (needs === 'guest') {
      return `cambia a una pestaña sin sesión${name ? ` (${name})` : ''}`;
    }
    return `cambia a la pestaña ${name || (needs ? WINDOW_LABELS[needs] : '')}`.trim();
  }

  // ---------- Server health ----------

  protected wakeServer(): void {
    this.pingHealth();
  }

  private pingHealth(): void {
    if (this.healthInFlight) {
      return;
    }
    this.healthInFlight = true;
    const wasReady = this.serverState() === 'ready';
    if (!wasReady) {
      this.serverState.set('waking');
    }
    this.api.health().subscribe({
      next: () => {
        this.healthInFlight = false;
        this.serverState.set('ready');
        if (!wasReady && this.api.key() && this.keyState() === 'error') {
          this.validateKey();
        }
      },
      error: () => {
        this.healthInFlight = false;
        this.serverState.set('offline');
      },
    });
  }

  // ---------- Demo key ----------

  protected openKeyDialog(): void {
    this.keyInput.set('');
    this.keyDialogOpen.set(true);
  }

  protected onKeyInput(event: Event): void {
    this.keyInput.set((event.target as HTMLInputElement).value);
  }

  protected saveKey(event: Event): void {
    event.preventDefault();
    const value = this.keyInput().trim();
    this.keyDialogOpen.set(false);
    if (value.length === 0) {
      return;
    }
    this.api.setKey(value);
    this.keyInput.set('');
    this.validateKey();
  }

  protected removeKey(): void {
    this.api.clearKey();
    this.keyDialogOpen.set(false);
    this.keyInput.set('');
    this.keyState.set('none');
    this.keyMessage.set(null);
    this.status.set(null);
  }

  private validateKey(): void {
    this.keyState.set('checking');
    this.keyMessage.set(null);
    this.api.status().subscribe({
      next: (st) => {
        this.status.set(st);
        this.keyState.set('valid');
      },
      error: (err: unknown) => {
        this.status.set(null);
        switch (this.errorKind(err)) {
          case 'invalid':
            this.keyState.set('invalid');
            this.keyMessage.set('Clave inválida');
            break;
          case 'disabled':
          case 'notfound':
            this.keyState.set('disabled');
            this.keyMessage.set('Reinicio deshabilitado en el servidor');
            break;
          case 'throttled':
            this.keyState.set('throttled');
            this.keyMessage.set('Demasiados intentos. Espera un momento y reintenta.');
            break;
          default:
            this.keyState.set('error');
            this.keyMessage.set('No se pudo verificar la clave. ¿Servidor dormido?');
        }
      },
    });
  }

  private refreshStatus(): void {
    this.api.status().subscribe({
      next: (st) => this.status.set(st),
      error: () => undefined,
    });
  }

  private errorKind(err: unknown): DemoErrorKind {
    if (!(err instanceof HttpErrorResponse)) {
      return 'other';
    }
    const body = typeof err.error === 'object' && err.error !== null ? err.error : null;
    const code = (body as { errorCode?: string } | null)?.errorCode;
    switch (code) {
      case 'DEMO_KEY_INVALID':
        return 'invalid';
      case 'DEMO_DISABLED':
        return 'disabled';
      case 'DEMO_CHECKPOINT_NOT_FOUND':
        return 'notfound';
      case 'DEMO_KEY_THROTTLED':
        return 'throttled';
    }
    if (err.status === 403) {
      return 'invalid';
    }
    if (err.status === 429) {
      return 'throttled';
    }
    if (err.status === 404) {
      return 'notfound';
    }
    return 'other';
  }

  private describeError(err: unknown, fallback: string): string {
    switch (this.errorKind(err)) {
      case 'invalid':
        this.keyState.set('invalid');
        return 'Clave inválida';
      case 'disabled':
        this.keyState.set('disabled');
        return 'Reinicio deshabilitado en el servidor';
      case 'notfound':
        return 'Ese punto de restauración ya no existe';
      case 'throttled':
        return 'Demasiados intentos. Espera un momento y reintenta.';
      default:
        return extractErrorMessage(err, fallback);
    }
  }

  // ---------- Restore points ----------

  private saveCheckpoint(stepIndex: number, silent = false): void {
    this.api.saveCheckpoint(demoCheckpointName(stepIndex), stepIndex).subscribe({
      next: (checkpoint) => {
        this.upsertCheckpoint(checkpoint);
        if (!silent) {
          this.showToast('ok', 'Punto guardado ✓', 2000);
        }
      },
      error: (err: unknown) =>
        this.showToast(
          'warn',
          `No se guardó el punto del paso ${stepIndex}: ${this.describeError(err, 'error del servidor')}`,
          6000,
        ),
    });
  }

  private upsertCheckpoint(checkpoint: DemoCheckpoint): void {
    this.status.update((st) =>
      st
        ? {
            ...st,
            checkpoints: [...st.checkpoints.filter((c) => c.name !== checkpoint.name), checkpoint],
          }
        : st,
    );
  }

  protected askRepeat(): void {
    const current = this.step();
    if (!this.canRepeat() || !current) {
      return;
    }
    const name = demoCheckpointName(this.index());
    this.confirmRequest.set({
      kind: 'repeat',
      title: 'Repetir este paso',
      message:
        `Se restaurará la base de datos al punto «${name}», guardado al llegar al paso ` +
        `${this.index()} («${current.title}»). Se perderán los datos creados después de ese punto ` +
        'y los puntos de pasos posteriores.',
      acceptLabel: 'Restaurar paso',
    });
  }

  protected askReset(): void {
    if (!this.hasValidKey()) {
      return;
    }
    this.confirmRequest.set({
      kind: 'reset',
      title: 'Reiniciar demo',
      message:
        'Se restaurarán los datos originales de la demo y se borrarán todos los puntos guardados ' +
        '(paso-*). Se perderá todo lo creado durante la demo.' +
        (this.index() === 0 ? '' : ' Volverás al paso 1.'),
      acceptLabel: 'Reiniciar demo',
    });
  }

  protected cancelConfirm(): void {
    this.confirmRequest.set(null);
  }

  protected onConfirmClosed(): void {
    this.confirmRequest.set(null);
  }

  protected acceptConfirm(): void {
    const request = this.confirmRequest();
    this.confirmRequest.set(null);
    if (!request) {
      return;
    }
    if (request.kind === 'repeat') {
      this.runRepeat();
    } else {
      this.runReset();
    }
  }

  private runRepeat(): void {
    const name = demoCheckpointName(this.index());
    this.restoring.set(true);
    this.api.restoreCheckpoint(name).subscribe({
      next: (result) => {
        this.finishRestore(name, result);
        this.remote.cancel();
        this.setPointer(this.index(), 0);
      },
      error: (err: unknown) => this.failRestore(err),
    });
  }

  private runReset(): void {
    this.restoring.set(true);
    this.api.reset().subscribe({
      next: (result) => {
        this.finishRestore('reset', result);
        this.remote.cancel();
        if (this.index() !== 0 && this.steps.length > 1) {
          this.setPointer(1, 0);
          if (this.hasValidKey()) {
            this.saveCheckpoint(1, true);
          }
        } else {
          this.setPointer(this.index(), 0);
        }
      },
      error: (err: unknown) => this.failRestore(err),
    });
  }

  private finishRestore(name: string, result: DemoRestoreResult | null): void {
    this.restoring.set(false);
    this.sync.notifyRestored(name);
    if (result?.status) {
      this.status.set(result.status);
    } else {
      this.refreshStatus();
    }
    this.showToast(
      'ok',
      'Base restaurada. Si la app está en otro dispositivo, recárgala (F5).',
      9000,
    );
  }

  private failRestore(err: unknown): void {
    this.restoring.set(false);
    const notFound = this.errorKind(err) === 'notfound';
    this.showToast('warn', `No se pudo restaurar: ${this.describeError(err, 'error del servidor')}`, 7000);
    if (notFound) {
      this.refreshStatus();
    }
  }

  // ---------- Toast ----------

  private showToast(kind: ToastKind, text: string, durationMs: number): void {
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
    this.toast.set({ kind, text });
    this.toastTimer = setTimeout(() => this.toast.set(null), durationMs);
  }
}
