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
import { buildDemoAutomation, DEMO_AUTOMATION } from './demo-automation';
import { getLimaTodayIso, normalizeOperationalIsoDate } from './demo-dates';
import { buildDemoGlossary, DEMO_GLOSSARY, resolveGlossaryTerm } from './demo-glossary';
import { DemoRemoteService } from './demo-remote.service';
import { buildDemoScript, DEMO_SCRIPT } from './demo-script';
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
export const DEMO_STEP_STORAGE_KEY = 'credi_demo_step_v2';

/** localStorage key remembering the current action index inside the step. */
export const DEMO_ACTION_STORAGE_KEY = 'credi_demo_action_v2';

/** Interval between health pings that keep the backend instance awake. */
export const DEMO_HEALTH_INTERVAL_MS = 30_000;

/** Total target duration of the live defense in seconds (20:00). */
const TARGET_DEMO_SECONDS = 1200;
const TIMER_AMBER_AT_SECONDS = 1020; // 17:00
const TIMER_RED_AT_SECONDS = 1170; // 19:30

type ServerState = 'ready' | 'waking' | 'offline';
type KeyState = 'none' | 'checking' | 'valid' | 'invalid' | 'disabled' | 'throttled' | 'error';
type ViewMode = 'paso' | 'guion';
type ConsoleTab = 'main' | 'extra' | 'glossary';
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

interface IndexedStep {
  step: DemoStep;
  globalIndex: number;
  trackIndex: number;
}

interface StepGroup {
  section: string;
  items: IndexedStep[];
}

interface VoucherInfo {
  image: string;
  label: string;
  operation: string | null;
  stepTitle: string;
}

interface AutofillView {
  kind: AutofillKind;
  text: string;
  manualFields: readonly DemoField[];
}

interface ResolvedStepTerm {
  chip: string;
  entry: DemoTerm | null;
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

/**
 * Hidden presenter console (/demo): manual-first live defense script with 1-click field copy,
 * uncropped guide captures, clickable inline term explanations, dedicated glossary tab,
 * prepared Yape/Plin voucher modal, 10:00 pacing clock and optional backup autofill.
 */
@Component({
  selector: 'app-demo-console-page',
  standalone: true,
  template: `
    <div class="demo-console min-h-dvh flex flex-col bg-paper text-ink print:h-auto print:block print:bg-white">
      <header
        class="shrink-0 bg-white border-b border-border px-3 py-1.5 print:hidden"
        data-testid="demo-header"
      >
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h1 class="text-base font-extrabold mr-1">Credi · Guion</h1>

          <div
            class="inline-flex rounded-[10px] border border-border bg-slate-50 p-0.5"
            role="tablist"
            aria-label="Secciones de la consola"
          >
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="activeTab() === 'main' && view() === 'paso'"
              (click)="selectTab('main')"
              data-testid="demo-track-main"
              class="min-h-[36px] px-2.5 rounded-[8px] text-xs font-bold transition-colors"
              [class]="activeTab() === 'main' && view() === 'paso' ? 'bg-emerald text-white' : 'text-slate hover:text-ink'"
            >
              Expo 20 min
            </button>
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="activeTab() === 'extra' && view() === 'paso'"
              (click)="selectTab('extra')"
              data-testid="demo-track-extra"
              class="min-h-[36px] px-2.5 rounded-[8px] text-xs font-bold transition-colors"
              [class]="activeTab() === 'extra' && view() === 'paso' ? 'bg-indigo-600 text-white' : 'text-slate hover:text-ink'"
            >
              Extra / Preguntas
            </button>
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="activeTab() === 'glossary' && view() === 'paso'"
              (click)="selectTab('glossary')"
              data-testid="demo-tab-glossary"
              class="min-h-[36px] px-2.5 rounded-[8px] text-xs font-bold transition-colors"
              [class]="activeTab() === 'glossary' && view() === 'paso' ? 'bg-slate-800 text-white' : 'text-slate hover:text-ink'"
            >
              Glosario
            </button>
          </div>

          <button
            type="button"
            (click)="openKeyDialog()"
            data-testid="demo-key-btn"
            class="min-h-[36px] px-2.5 rounded-[10px] border text-xs font-semibold"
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
            @if (preparedVouchers().length > 0) {
              <button
                type="button"
                (click)="toggleVouchersDrawer()"
                data-testid="demo-vouchers-drawer-btn"
                [attr.aria-expanded]="vouchersDrawerOpen()"
                class="min-h-[36px] px-2.5 rounded-[10px] border border-indigo-300 bg-indigo-50 text-xs font-bold text-indigo-900 hover:bg-indigo-100"
              >
                Vouchers ({{ preparedVouchers().length }})
              </button>
            }

            <button
              type="button"
              (click)="resetTimer()"
              data-testid="demo-timer"
              class="min-h-[36px] min-w-[44px] px-2.5 rounded-[10px] border text-xs font-mono font-bold tabular-nums"
              [class]="timerClass()"
              title="Reloj de exposición (meta 20:00). Toca para reiniciar."
              [attr.aria-label]="'Tiempo transcurrido ' + elapsedLabel() + '. Pulsa para reiniciar.'"
            >
              {{ elapsedLabel() }}
            </button>
            <span data-testid="demo-timer-pace" aria-live="polite" class="text-xs font-semibold text-ink">
              {{ timerPace() }}
            </span>

            <button
              type="button"
              #listTrigger
              aria-controls="demo-step-drawer"
              (click)="toggleList()"
              [attr.aria-expanded]="listOpen()"
              data-testid="demo-list-btn"
              class="min-h-[36px] px-3 rounded-[10px] border border-border bg-white text-xs font-semibold hover:bg-slate-50"
            >
              {{ listButtonLabel() }}
            </button>

            <button
              type="button"
              (click)="toggleView()"
              data-testid="demo-view-toggle"
              [attr.aria-pressed]="view() === 'guion'"
              class="min-h-[36px] px-3 rounded-[10px] border border-border text-xs font-semibold"
              [class]="view() === 'guion' ? 'bg-emerald text-white' : 'bg-white hover:bg-slate-50'"
            >
              Ver guion completo
            </button>
          </div>
        </div>

        @if (vouchersDrawerOpen() && preparedVouchers().length > 0) {
          <div
            class="mt-2 pt-2 border-t border-border flex flex-wrap items-center gap-2"
            data-testid="demo-vouchers-drawer"
          >
            <span class="text-xs font-extrabold uppercase tracking-wide text-slate">Respaldo POS:</span>
            @for (v of preparedVouchers(); track v.image) {
              <div class="inline-flex items-center gap-1.5 rounded-[10px] border border-border bg-slate-50 px-2.5 py-1 text-xs">
                <button
                  type="button"
                  (click)="openVoucherModal(v)"
                  [attr.data-testid]="'demo-drawer-voucher-' + $index"
                  class="font-bold text-indigo-900 hover:underline"
                >
                  {{ v.label }}
                </button>
                @if (v.operation; as op) {
                  <button
                    type="button"
                    (click)="copy(op, 'N.º operación')"
                    [attr.data-testid]="'demo-drawer-copy-' + $index"
                    class="px-2 py-0.5 rounded border border-border bg-white text-[11px] font-semibold hover:bg-slate-100"
                  >
                    Copiar {{ op }}
                  </button>
                }
              </div>
            }
          </div>
        }
      </header>

      <main class="flex-1 min-w-0">
        @if (view() === 'paso') {
          @if (activeTab() === 'glossary') {
            <section
              class="mx-auto max-w-5xl p-4 space-y-3 print:hidden"
              aria-label="Glosario"
              data-testid="demo-glossary"
            >
              <div class="credi-card p-4 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 class="text-lg font-extrabold">Glosario financiero y operativo</h2>
                    <p class="text-xs text-slate">
                      Definiciones en español claro alineadas con Credi ({{ formatDate(operationalDate()) }}).
                    </p>
                  </div>
                  <span class="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate tabular-nums">
                    {{ glossaryResults().length }} términos
                  </span>
                </div>
                <label for="demo-glossary-search" class="sr-only">Buscar término en el glosario</label>
                <input
                  id="demo-glossary-search"
                  type="search"
                  class="credi-input"
                  placeholder="Buscar término o concepto (ej. TEA, gracia, Art. 1257, BCRP)"
                  autocomplete="off"
                  [value]="glossaryQuery()"
                  (input)="onGlossaryInput($event)"
                  data-testid="demo-glossary-search"
                />
                <ul class="grid grid-cols-1 md:grid-cols-2 gap-2.5" data-testid="demo-glossary-results">
                  @for (term of glossaryResults(); track term.term) {
                    <li class="rounded-[10px] border border-border bg-slate-50 px-3.5 py-2.5 space-y-1">
                      <p class="text-sm font-extrabold text-ink">{{ term.term }}</p>
                      <p class="text-sm leading-snug text-ink/90">{{ term.definition }}</p>
                      @if (term.example) {
                        <p class="text-xs font-medium text-slate">Ej.: {{ term.example }}</p>
                      }
                    </li>
                  } @empty {
                    <li class="text-sm text-slate md:col-span-2" data-testid="demo-glossary-empty">
                      Sin resultados.
                    </li>
                  }
                </ul>
              </div>
            </section>
          } @else {
            <div class="mx-auto max-w-7xl p-3 lg:p-4 print:hidden">
              @if (step(); as s) {
                @let activeWindow = actionWindow() ?? s.window;
                <article
                  class="credi-card p-4 lg:p-5 space-y-4"
                  aria-label="Paso actual"
                  data-testid="demo-step-card"
                >
                  <div class="flex flex-wrap items-center gap-2 text-xs">
                    <span class="font-extrabold text-emerald" data-testid="demo-step-counter">
                      {{ stepCounterText() }}
                    </span>
                    <span class="text-slate" data-testid="demo-step-section">{{ s.section }}</span>
                    <span
                      class="rounded-full px-2.5 py-0.5 font-bold"
                      [class]="windowClass(activeWindow)"
                      data-testid="demo-step-window"
                      >{{ windowLabel(activeWindow) }}</span
                    >
                    @if (s.targetTimeRange) {
                      <span
                        class="rounded-full px-2.5 py-0.5 font-mono font-bold bg-slate-100 text-ink tabular-nums"
                        data-testid="demo-step-time-range"
                      >
                        {{ s.targetTimeRange }}
                      </span>
                    }

                    <div class="ml-auto flex flex-wrap items-center gap-2">
                      <span
                        class="rounded-full px-2.5 py-0.5 text-xs font-bold"
                        [class]="tabHintClass()"
                        role="status"
                        data-testid="demo-visible-tab"
                        >{{ visibleTabText() }}</span
                      >
                      @if (actionRoute() && activeWindow !== 'preparacion') {
                        <button
                          type="button"
                          (click)="openViewInTab()"
                          data-testid="demo-open-view-btn"
                          class="min-h-[32px] px-3 rounded-[10px] border border-emerald bg-emerald-soft text-emerald text-xs font-bold hover:bg-emerald hover:text-white transition-colors"
                        >
                          Abrir vista en pestaña
                        </button>
                      }
                    </div>
                  </div>

                  <div class="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 class="text-2xl font-extrabold leading-tight" data-testid="demo-step-title">
                      {{ s.title }}
                    </h2>
                    @if (actionRoute(); as route) {
                      <code
                        class="text-xs font-mono bg-slate-100 rounded px-2 py-0.5 text-slate"
                        data-testid="demo-step-route"
                        >{{ route }}</code
                      >
                    }
                  </div>

                  <div class="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-5 items-start">
                    <!-- Left: large uncropped guide capture + compact on-screen actions + credentials/voucher -->
                    <div class="space-y-3 min-w-0">
                      @if (activeGuideImage(); as guideImg) {
                        <section
                          class="rounded-xl border border-slate-200 bg-white p-3 space-y-2"
                          aria-label="Guía visual"
                          data-testid="demo-guide-card"
                        >
                          <div class="flex items-center justify-between gap-2">
                            <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate">Guía visual</h3>
                            <button
                              type="button"
                              (click)="openGuideModal()"
                              data-testid="demo-guide-zoom-btn"
                              class="min-h-[30px] px-2.5 rounded-[8px] border border-border bg-white text-xs font-semibold hover:bg-slate-100"
                            >
                              Ampliar guía
                            </button>
                          </div>
                          <button
                            type="button"
                            (click)="openGuideModal()"
                            class="w-full block text-left rounded-lg"
                          >
                            @if (!isImageFailed(guideImg)) {
                              <img
                                [src]="guideImg"
                                [alt]="activeGuideCaption() ?? s.title"
                                (error)="markImageFailed(guideImg)"
                                class="w-full h-auto object-contain rounded-lg border border-slate-200 bg-slate-50"
                                data-testid="demo-guide-thumb"
                              />
                            } @else {
                              <div
                                class="px-3 py-6 text-xs text-slate text-center rounded-lg border border-slate-200 bg-slate-50"
                                data-testid="demo-guide-fallback"
                              >
                                Captura guía pendiente (<code class="font-mono">{{ guideImg }}</code>)
                              </div>
                            }
                          </button>
                          @if (activeGuideCaption(); as caption) {
                            <p class="text-xs font-semibold text-slate" data-testid="demo-guide-caption">
                              {{ caption }}
                            </p>
                          }
                        </section>
                      }

                      @if (s.login; as lg) {
                        <div
                          class="rounded-[10px] border border-border bg-slate-50 px-3 py-2 text-sm space-y-1"
                          data-testid="demo-step-login"
                        >
                          <p class="text-[11px] font-bold uppercase tracking-wide text-slate">
                            Acceso · {{ lg.profile }}
                          </p>
                          <div class="flex items-center gap-2">
                            <span class="w-14 text-slate">Usuario</span>
                            <code class="font-mono font-bold break-all" data-testid="demo-login-user">{{ lg.user }}</code>
                            <button
                              type="button"
                              (click)="copy(lg.user, 'Usuario')"
                              data-testid="demo-copy-user"
                              class="ml-auto min-h-[32px] px-2.5 rounded-[8px] border border-border bg-white text-xs font-semibold hover:bg-slate-100"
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
                              class="ml-auto min-h-[32px] px-2.5 rounded-[8px] border border-border bg-white text-xs font-semibold hover:bg-slate-100"
                              aria-label="Copiar clave"
                            >
                              Copiar
                            </button>
                          </div>
                        </div>
                      }

                      @if (activeVoucher(); as voucher) {
                        <div
                          class="rounded-[10px] border border-indigo-200 bg-indigo-50 px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                          data-testid="demo-voucher-banner"
                        >
                          <div class="text-xs">
                            <p class="font-extrabold text-indigo-950">{{ voucher.label }}</p>
                            <p class="text-indigo-800">Comprobante listo para mostrar como respaldo en vivo.</p>
                          </div>
                          <button
                            type="button"
                            (click)="openVoucherModal(voucher)"
                            data-testid="demo-voucher-btn"
                            class="min-h-[36px] px-3 rounded-[10px] bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
                          >
                            Ver voucher preparado
                          </button>
                        </div>
                      }

                      <section class="rounded-xl border border-border bg-white p-3 space-y-2" aria-labelledby="demo-hacer">
                        <h3 id="demo-hacer" class="text-xs font-extrabold text-emerald">
                          Acción en pantalla
                        </h3>
                        <ol class="space-y-1.5" data-testid="demo-actions">
                          @for (action of s.actions; track action.id; let i = $index) {
                            <li>
                              <button
                                type="button"
                                (click)="goToAction(i)"
                                [attr.data-testid]="'demo-action-' + i"
                                [attr.aria-current]="i === actionIndex() ? 'step' : null"
                                class="w-full text-left rounded-[10px] border px-3 py-1.5 flex gap-2 items-start transition-colors"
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
                                  class="flex-1 text-sm leading-snug"
                                  [class.font-bold]="i === actionIndex()"
                                  [class.line-through]="i < actionIndex()"
                                  >{{ action.do }}</span
                                >
                              </button>
                            </li>
                          }
                        </ol>

                        @if (action(); as a) {
                          <div class="pt-1 space-y-2" aria-label="Acción actual" data-testid="demo-current-action">
                            @if (a.fields && a.fields.length > 0) {
                              <ul class="space-y-1" data-testid="demo-fields">
                                @for (f of a.fields; track $index) {
                                  <li
                                    class="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[8px] bg-slate-50 px-2.5 py-1.5"
                                    [attr.data-testid]="'demo-field-' + $index"
                                  >
                                    <span class="text-xs text-slate">{{ f.label }}</span>&ngsp;<span
                                      aria-hidden="true"
                                      class="text-slate"
                                      >→</span
                                    >&ngsp;<code class="font-mono text-sm font-bold break-all">{{ f.value }}</code>
                                    <button
                                      type="button"
                                      (click)="copy(f.value, f.label)"
                                      [attr.data-testid]="'demo-copy-field-' + $index"
                                      class="ml-auto min-h-[30px] px-2.5 rounded-[8px] border border-border bg-white text-xs font-semibold hover:bg-slate-100"
                                      [attr.aria-label]="'Copiar ' + f.label"
                                    >
                                      Copiar
                                    </button>
                                  </li>
                                }
                              </ul>
                            }

                            @if (a.press) {
                              <p class="text-sm font-extrabold text-ink" data-testid="demo-press">
                                Pulsa «{{ a.press }}»
                              </p>
                            }

                            @if (autofill(); as af) {
                              <div class="flex flex-wrap items-center gap-2">
                                <span
                                  class="rounded-full px-2.5 py-0.5 text-xs font-bold"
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
                                    data-testid="demo-autofill-backup-inline"
                                    class="min-h-[32px] px-2.5 rounded-[8px] border border-border bg-white text-xs font-semibold hover:bg-slate-50"
                                  >
                                    Auto-llenar (respaldo)
                                  </button>
                                }
                              </div>
                              @if (af.manualFields.length > 0) {
                                <ul
                                  class="space-y-0.5 text-xs font-semibold text-red-900"
                                  data-testid="demo-autofill-manual"
                                >
                                  @for (f of af.manualFields; track $index) {
                                    <li>Llénalo a mano: {{ f.label }} → {{ f.value }}</li>
                                  }
                                </ul>
                              }
                            }
                          </div>
                        }
                      </section>
                    </div>

                    <!-- Right: single unified spoken script + clickable term chips + key figures + Q&A -->
                    <section class="space-y-3 min-w-0" aria-label="Qué decir y mostrar">
                      <div class="rounded-xl border border-emerald/25 bg-emerald-soft/25 p-4 space-y-3">
                        <h3 class="text-xs font-extrabold text-emerald">
                          Guion hablado
                        </h3>
                        <blockquote
                          class="border-l-4 border-emerald pl-3.5 text-lg xl:text-xl font-medium leading-relaxed text-ink whitespace-pre-line"
                          data-testid="demo-say"
                        >
                          “{{ unifiedSay() }}”
                        </blockquote>

                        @if (resolvedTerms().length > 0) {
                          <div class="pt-1 space-y-2" data-testid="demo-terms-section">
                            <p class="text-[11px] font-bold uppercase tracking-wide text-slate">
                              Conceptos clave (toca para repasar)
                            </p>
                            <div class="flex flex-wrap gap-1.5" data-testid="demo-term-chips">
                              @for (item of resolvedTerms(); track item.chip; let i = $index) {
                                <button
                                  type="button"
                                  (click)="toggleTermChip(item.chip)"
                                  [attr.data-testid]="'demo-term-chip-' + i"
                                  [attr.aria-pressed]="activeTermChip() === item.chip"
                                  class="min-h-[30px] rounded-full border px-2.5 py-0.5 text-xs font-bold transition-colors"
                                  [class]="
                                    activeTermChip() === item.chip
                                      ? 'border-emerald bg-emerald text-white'
                                      : 'border-border bg-white text-emerald hover:bg-emerald-soft'
                                  "
                                >
                                  {{ item.chip }}
                                </button>
                              }
                            </div>

                            @if (selectedTermEntry(); as term) {
                              <div
                                class="rounded-lg border border-emerald/30 bg-white p-3 text-sm space-y-1 shadow-sm"
                                data-testid="demo-term-panel"
                              >
                                <div class="flex items-start justify-between gap-2">
                                  <p class="font-extrabold text-ink">{{ term.term }}</p>
                                  <button
                                    type="button"
                                    (click)="activeTermChip.set(null)"
                                    data-testid="demo-term-close"
                                    class="text-xs font-semibold text-slate hover:text-ink"
                                    aria-label="Cerrar explicación"
                                  >
                                    Cerrar
                                  </button>
                                </div>
                                <p class="leading-snug text-ink/90">{{ term.definition }}</p>
                                @if (term.example) {
                                  <p class="text-xs font-medium text-slate">Ej.: {{ term.example }}</p>
                                }
                              </div>
                            }
                          </div>
                        }
                      </div>

                      @if (s.profCheck?.length) {
                          <section class="rounded-xl border border-border bg-white p-3" data-testid="demo-prof-check">
                            <h4 class="text-sm font-bold text-ink">Datos para la calculadora del profesor</h4>
                            <ul class="mt-1 list-disc pl-5 text-sm text-slate">
                              @for (item of s.profCheck; track item) {
                                <li>{{ item }}</li>
                              }
                            </ul>
                          </section>
                        }

                      <div
                        class="rounded-xl border border-border bg-white p-4 space-y-1.5"
                        [hidden]="shownFigures().length === 0"
                      >
                        <h3 class="text-xs font-extrabold uppercase tracking-wider text-emerald">
                          Cifras clave en pantalla
                        </h3>
                        <ul class="space-y-1" data-testid="demo-show">
                          @for (item of shownFigures(); track $index) {
                            <li class="text-lg xl:text-xl font-extrabold leading-snug tabular-nums">{{ item }}</li>
                          }
                        </ul>
                      </div>

                      @if (s.ifAsked && s.ifAsked.length > 0) {
                        <div class="rounded-xl border border-border bg-white p-3 space-y-1.5" data-testid="demo-if-asked">
                          <h3 class="text-xs font-extrabold uppercase tracking-wider text-emerald">Si preguntan</h3>
                          <div class="space-y-1">
                            @for (qa of s.ifAsked; track $index) {
                              <details class="rounded-[10px] border border-border" [attr.data-testid]="'demo-qa-' + $index">
                                <summary class="min-h-[38px] px-3 py-1.5 cursor-pointer text-sm font-bold">
                                  {{ qa.q }}
                                </summary>
                                <p class="px-3 pb-3 text-sm leading-snug text-ink/90">{{ qa.a }}</p>
                              </details>
                            }
                          </div>
                        </div>
                      }
                    </section>
                  </div>
                </article>
              } @else {
                <p class="credi-card p-4 text-sm" data-testid="demo-empty">
                  No hay pasos en esta sección del guion.
                </p>
              }
            </div>
          }
        } @else {
          <section class="mx-auto max-w-4xl p-3 print:p-0" aria-label="Guion completo" data-testid="demo-full-script">
            <div class="flex items-center justify-between gap-2 mb-3 print:hidden">
              <h2 class="text-lg font-extrabold">Guion completo ({{ steps().length }} pasos)</h2>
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
              @for (s of steps(); track s.id; let i = $index) {
                <li
                  class="credi-card p-3 text-sm break-inside-avoid print:border-slate-400"
                  [attr.data-testid]="'demo-full-step-' + i"
                >
                  <p class="text-xs text-slate">
                    Paso {{ i }} · {{ s.section }} · {{ windowLabel(s.window) }}
                    @if (s.targetTimeRange) {
                      · {{ s.targetTimeRange }}
                    }
                    @if (s.extraOnly) {
                      · <strong>Extra</strong>
                    }
                  </p>
                  <h3 class="text-base font-extrabold">{{ s.title }}</h3>
                  @if (s.route) {
                    <p class="text-xs text-slate">Ruta: <code class="font-mono">{{ s.route }}</code></p>
                  }
                  @if (s.login; as lg) {
                    <p class="text-xs text-slate">
                      Acceso ({{ lg.profile }}): <code class="font-mono">{{ lg.user }}</code> ·
                      <code class="font-mono">{{ lg.password }}</code>
                    </p>
                  }
                  <p class="mt-1 text-xs font-extrabold text-emerald">Guion hablado</p>
                  <p class="whitespace-pre-line">“{{ s.say }}”</p>
                  @if (s.profCheck?.length) {
                          <section class="rounded-xl border border-border bg-white p-3" data-testid="demo-prof-check">
                            <h4 class="text-sm font-bold text-ink">Datos para la calculadora del profesor</h4>
                            <ul class="mt-1 list-disc pl-5 text-sm text-slate">
                              @for (item of s.profCheck; track item) {
                                <li>{{ item }}</li>
                              }
                            </ul>
                          </section>
                        }

                  <p class="mt-1 text-xs font-extrabold text-emerald">Acción en pantalla</p>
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
                      </li>
                    }
                  </ol>
                  @if (s.show.length > 0) {
                    <p class="mt-1 text-xs font-extrabold text-emerald">CIFRAS CLAVE</p>
                    <ul class="list-disc pl-5 font-bold">
                      @for (item of s.show; track $index) {
                        <li>{{ item }}</li>
                      }
                    </ul>
                  }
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
                </li>
              }
            </ol>
          </section>
        }
      </main>

      <!-- Hidden-by-default step drawer overlay (works identically on desktop and mobile) -->
      <dialog
        #stepListDialog
        id="demo-step-drawer"
        aria-label="Lista de pasos"
        class="fixed inset-0 m-0 h-dvh w-full max-h-none max-w-none overflow-hidden bg-transparent p-0 backdrop:bg-transparent open:flex print:hidden"
        (cancel)="$event.preventDefault(); closeList()"
        (close)="listOpen.set(false)"
        data-testid="demo-list-backdrop"
      >
        @if (listOpen()) {
          <aside
            class="w-80 max-w-[90vw] h-full flex flex-col bg-white border-r border-border shadow-xl min-h-0"
            aria-label="Lista de pasos"
            data-testid="demo-list-panel"
          >
            <div class="shrink-0 flex items-center justify-between gap-2 px-3 py-2 border-b border-border">
              <h2 class="text-sm font-extrabold">
                {{ track() === 'main' ? 'Pasos Expo' : 'Extra / Preguntas' }}
              </h2>
              <span class="text-xs font-semibold text-slate tabular-nums" data-testid="demo-progress-text">
                {{ trackPosition() + 1 }}/{{ visibleItems().length }}
              </span>
              <button
                type="button"
                (click)="closeList()"
                data-dialog-autofocus
                data-testid="demo-list-close"
                class="min-h-[36px] px-3 rounded-[10px] text-xs font-semibold border border-border hover:bg-slate-100"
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
            <ol class="flex-1 min-h-0 overflow-y-auto px-1 pb-1">
              @for (group of groups(); track group.items[0].globalIndex) {
                <li>
                  <p class="sticky top-0 bg-slate-50 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-slate border-b border-border">
                    {{ group.section }}
                  </p>
                  <ol>
                    @for (item of group.items; track item.globalIndex) {
                      <li>
                        <button
                          type="button"
                          (click)="jump(item.globalIndex)"
                          [attr.data-testid]="'demo-list-item-' + item.globalIndex"
                          [attr.aria-current]="item.globalIndex === index() ? 'step' : null"
                          class="w-full min-h-[40px] text-left px-3 py-1.5 flex items-center gap-2 border-b border-border hover:bg-slate-50"
                          [class.bg-emerald-soft]="item.globalIndex === index()"
                          [class.opacity-60]="item.trackIndex < trackPosition()"
                        >
                          <span class="w-6 text-[11px] font-mono text-slate shrink-0">
                            {{ item.trackIndex < trackPosition() ? '✓' : (track() === 'extra' ? 'E' + (item.trackIndex + 1) : item.trackIndex) }}
                          </span>
                          <span
                            class="flex-1 text-[13px] leading-snug"
                            [class.font-extrabold]="item.globalIndex === index()"
                            [class.font-semibold]="item.globalIndex !== index()"
                            >{{ item.step.title }}</span
                          >
                          @if (item.step.optional) {
                            <span class="rounded-full bg-amber-100 text-amber-900 px-1.5 py-0.5 text-[10px] font-bold"
                              >Opcional</span
                            >
                          }
                          @if (hasCheckpoint(item.globalIndex)) {
                            <span
                              class="text-[10px] font-bold text-emerald"
                              [attr.data-testid]="'demo-list-saved-' + item.globalIndex"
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
          <button
            type="button"
            class="flex-1 bg-black/30"
            (click)="closeList()"
            aria-label="Cerrar lista de pasos"
            tabindex="-1"
          ></button>
        }
      </dialog>

      @if (view() === 'paso' && activeTab() !== 'glossary') {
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
              class="min-h-[52px] px-5 rounded-[12px] border border-border bg-white text-base font-extrabold hover:bg-slate-50 disabled:opacity-40"
            >
              <span aria-hidden="true">◀</span> Anterior
            </button>
            <button
              type="button"
              (click)="next()"
              [disabled]="!canNext()"
              data-testid="demo-next-btn"
              class="min-h-[52px] min-w-[12rem] flex-1 max-w-sm rounded-[12px] bg-emerald text-white text-xl font-extrabold hover:bg-emerald-hover disabled:opacity-40"
            >
              Siguiente <span aria-hidden="true">▶</span>
            </button>
            <button
              type="button"
              (click)="repeatAction()"
              [disabled]="!hasAutomation()"
              data-testid="demo-autofill-btn"
              class="min-h-[44px] px-3 rounded-[10px] border border-border bg-white text-sm font-bold hover:bg-slate-50 disabled:opacity-50"
            >
              Auto-llenar (respaldo)
            </button>
            <button
              type="button"
              (click)="askRepeat()"
              [disabled]="!canRepeat()"
              data-testid="demo-repeat-btn"
              class="min-h-[44px] px-3 rounded-[10px] border border-border bg-white text-sm font-bold hover:bg-slate-50 disabled:opacity-50"
            >
              ↺ Repetir este paso
            </button>
            <button
              type="button"
              (click)="askReset()"
              [disabled]="!hasValidKey()"
              data-testid="demo-reset-btn"
              class="min-h-[44px] px-3 rounded-[10px] border border-red-300 bg-white text-sm font-bold text-red-800 hover:bg-red-50 disabled:opacity-50"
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
                  class="min-h-[38px] px-3 rounded-[10px] border border-border bg-white text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
                >
                  Despertar servidor
                </button>
              }
              <p class="text-sm font-bold tabular-nums" data-testid="demo-system-clock" title="Fecha operativa en Lima">
                <span data-testid="demo-system-date">{{ formatDate(operationalDate()) }}</span>
                @if (fixedClock() !== null) {
                  <span data-testid="demo-clock-mode"> · {{ fixedClock() ? 'Reloj fijo' : 'Reloj real de Lima' }}</span>
                }
                @if (status(); as st) {
                  @if (formatTime(st.systemDateTime); as time) {
                    <span class="text-slate" data-testid="demo-system-time"> · {{ time }}</span>
                  }
                }
              </p>
            </div>
          </div>
          <p class="mt-1 text-[11px] text-muted hidden lg:block">
            Teclas: → · Espacio · AvPág = siguiente (solo avanza texto) · ← · RePág = anterior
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
        #guideDialog
        class="credi-card p-0 w-[min(94vw,64rem)] shadow-xl"
        aria-labelledby="demo-guide-modal-title"
        (close)="guideDialogOpen.set(false)"
        data-testid="demo-guide-dialog"
      >
        @if (activeGuideImage(); as guideImg) {
          <div class="p-4 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <h2 id="demo-guide-modal-title" class="text-lg font-extrabold">Guía visual ampliada</h2>
              <button
                type="button"
                (click)="guideDialogOpen.set(false)"
                data-testid="demo-guide-close"
                data-dialog-autofocus
                class="min-h-[40px] px-4 rounded-[10px] border border-border bg-white text-sm font-semibold hover:bg-slate-50"
              >
                Cerrar
              </button>
            </div>
            @if (!isImageFailed(guideImg)) {
              <img
                [src]="guideImg"
                [alt]="activeGuideCaption() ?? 'Guía visual'"
                (error)="markImageFailed(guideImg)"
                class="w-full max-h-[75vh] object-contain rounded-[10px] border border-border bg-slate-50"
                data-testid="demo-guide-modal-img"
              />
            } @else {
              <div class="rounded-[10px] border border-border bg-slate-100 p-8 text-center text-sm text-slate">
                Captura guía pendiente (<code class="font-mono">{{ guideImg }}</code>)
              </div>
            }
            @if (activeGuideCaption(); as caption) {
              <p class="text-sm font-semibold text-slate">{{ caption }}</p>
            }
          </div>
        }
      </dialog>

      <dialog
        #voucherDialog
        class="credi-card p-0 w-[min(92vw,30rem)] shadow-xl"
        aria-labelledby="demo-voucher-modal-title"
        (close)="modalVoucher.set(null)"
        data-testid="demo-voucher-dialog"
      >
        @if (modalVoucher(); as v) {
          <div class="p-4 space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div>
                <h2 id="demo-voucher-modal-title" class="text-lg font-extrabold">Voucher preparado</h2>
                <p class="text-sm font-semibold text-indigo-900" data-testid="demo-voucher-modal-label">
                  {{ v.label }}
                </p>
              </div>
              <button
                type="button"
                (click)="modalVoucher.set(null)"
                data-testid="demo-voucher-close"
                data-dialog-autofocus
                class="min-h-[40px] px-3 rounded-[10px] border border-border bg-white text-sm font-semibold hover:bg-slate-50"
              >
                Cerrar
              </button>
            </div>

            @if (!isImageFailed(v.image)) {
              <img
                [src]="v.image"
                [alt]="v.label"
                (error)="markImageFailed(v.image)"
                class="w-full max-h-[60vh] object-contain rounded-[10px] border border-border bg-slate-50"
                data-testid="demo-voucher-modal-img"
              />
            } @else {
              <div class="rounded-[10px] border border-border bg-slate-100 p-6 text-center text-sm text-slate">
                Imagen del voucher (<code class="font-mono">{{ v.image }}</code>)
              </div>
            }

            @if (v.operation; as op) {
              <div class="flex items-center justify-between gap-2 rounded-[10px] border border-border bg-slate-50 px-3 py-2">
                <div>
                  <p class="text-[11px] font-bold uppercase text-slate">N.º de operación</p>
                  <code class="font-mono text-base font-extrabold" data-testid="demo-voucher-modal-op">{{ op }}</code>
                </div>
                <button
                  type="button"
                  (click)="copy(op, 'N.º operación')"
                  data-testid="demo-voucher-copy-op"
                  class="min-h-[40px] px-4 rounded-[10px] bg-emerald text-white text-xs font-bold hover:bg-emerald-hover"
                >
                  Copiar N.º operación
                </button>
              </div>
            }
          </div>
        }
      </dialog>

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
  private readonly injectedAutomation = inject(DEMO_AUTOMATION_MAP);
  private readonly injectedGlossary = inject(DEMO_GLOSSARY_TERMS);
  private readonly injectedSteps = inject(DEMO_STEPS);

  private readonly stepListDialog = viewChild<ElementRef<HTMLDialogElement>>('stepListDialog');
  private readonly listTrigger = viewChild<ElementRef<HTMLButtonElement>>('listTrigger');
  private readonly confirmDialog = viewChild<ElementRef<HTMLDialogElement>>('confirmDialog');
  private readonly keyDialog = viewChild<ElementRef<HTMLDialogElement>>('keyDialog');
  private readonly guideDialog = viewChild<ElementRef<HTMLDialogElement>>('guideDialog');
  private readonly voucherDialog = viewChild<ElementRef<HTMLDialogElement>>('voucherDialog');

  private readonly healthOperationalDate = signal<string | null>(null);
  protected readonly fixedClock = signal<boolean | null>(null);
  protected readonly status = signal<DemoStatus | null>(null);
  protected readonly operationalDate = computed(() =>
    normalizeOperationalIsoDate(this.status()?.systemDate ?? this.healthOperationalDate() ?? getLimaTodayIso()),
  );

  protected readonly steps = computed<readonly DemoStep[]>(() =>
    this.injectedSteps === DEMO_SCRIPT ? buildDemoScript(this.operationalDate()) : this.injectedSteps,
  );
  private readonly automation = computed<Readonly<Record<string, readonly DemoOp[]>>>(() =>
    this.injectedAutomation === DEMO_AUTOMATION
      ? buildDemoAutomation(this.steps())
      : this.injectedAutomation,
  );
  private readonly glossary = computed<readonly DemoTerm[]>(() =>
    this.injectedGlossary === DEMO_GLOSSARY
      ? buildDemoGlossary(this.operationalDate())
      : this.injectedGlossary,
  );

  protected readonly index = signal(this.readStoredIndex());
  protected readonly actionIndex = signal(this.readStoredActionIndex());
  protected readonly activeTab = signal<ConsoleTab>(this.initialTrack());
  protected readonly track = computed<'main' | 'extra'>(() =>
    this.activeTab() === 'extra' ? 'extra' : 'main',
  );
  protected readonly view = signal<ViewMode>('paso');
  protected readonly listOpen = signal(false);
  protected readonly activeTermChip = signal<string | null>(null);
  protected readonly serverState = signal<ServerState>('waking');
  protected readonly keyState = signal<KeyState>(this.api.key() ? 'checking' : 'none');
  protected readonly keyMessage = signal<string | null>(null);
  protected readonly toast = signal<ToastMessage | null>(null);
  protected readonly restoring = signal(false);
  protected readonly confirmRequest = signal<ConfirmRequest | null>(null);
  protected readonly keyDialogOpen = signal(false);
  protected readonly guideDialogOpen = signal(false);
  protected readonly modalVoucher = signal<VoucherInfo | null>(null);
  protected readonly vouchersDrawerOpen = signal(false);
  protected readonly failedImages = signal<ReadonlySet<string>>(new Set());
  protected readonly keyInput = signal('');
  protected readonly elapsedSeconds = signal(0);
  protected readonly glossaryQuery = signal('');
  protected readonly apiKey = this.api.key;

  protected readonly visibleItems = computed<readonly IndexedStep[]>(() => {
    const wantExtra = this.track() === 'extra';
    const list: IndexedStep[] = [];
    this.steps().forEach((step, globalIndex) => {
      if (Boolean(step.extraOnly) === wantExtra) {
        list.push({ step, globalIndex, trackIndex: list.length });
      }
    });
    return list;
  });
  protected readonly trackPosition = computed(() => {
    const found = this.visibleItems().findIndex((item) => item.globalIndex === this.index());
    return found >= 0 ? found : 0;
  });
  protected readonly stepCounterText = computed(() => {
    const items = this.visibleItems();
    if (items.length === 0) {
      return '';
    }
    const pos = this.trackPosition();
    if (this.track() === 'extra') {
      return `Extra ${pos + 1} de ${items.length}`;
    }
    return `Paso ${pos} de ${Math.max(0, items.length - 1)}`;
  });
  protected readonly listButtonLabel = computed(() => {
    const items = this.visibleItems();
    if (items.length === 0) {
      return 'Ver pasos';
    }
    if (this.track() === 'extra') {
      return `Pasos ${this.trackPosition() + 1}/${items.length}`;
    }
    const maxStep = Math.max(0, items.length - 1);
    return `Pasos ${this.trackPosition()}/${maxStep}`;
  });

  protected readonly step = computed<DemoStep | null>(() => {
    const items = this.visibleItems();
    if (items.length === 0) {
      return null;
    }
    const current = this.steps()[this.index()];
    if (current && Boolean(current.extraOnly) === (this.track() === 'extra')) {
      return current;
    }
    return items[0].step;
  });
  protected readonly action = computed(() => this.step()?.actions[this.actionIndex()] ?? null);
  protected readonly actionWindow = computed(() => this.action()?.window ?? this.step()?.window);
  protected readonly unifiedSay = computed(() => {
    const st = this.step();
    if (!st) {
      return '';
    }
    return st.say;
  });
  protected readonly resolvedTerms = computed<readonly ResolvedStepTerm[]>(() => {
    const chips = this.step()?.terms ?? [];
    const list = this.glossary();
    return chips.map((chip) => ({ chip, entry: resolveGlossaryTerm(chip, list) }));
  });
  protected readonly selectedTermEntry = computed<DemoTerm | null>(() => {
    const chip = this.activeTermChip();
    if (!chip) {
      return null;
    }
    return this.resolvedTerms().find((item) => item.chip === chip)?.entry ?? null;
  });
  protected readonly shownFigures = computed<readonly string[]>(() => this.action()?.show ?? this.step()?.show ?? []);
  protected readonly activeGuideImage = computed(() => this.action()?.guideImage ?? this.step()?.guideImage ?? null);
  protected readonly activeGuideCaption = computed(
    () => this.action()?.guideCaption ?? this.step()?.guideCaption ?? null,
  );
  protected readonly activeVoucher = computed<VoucherInfo | null>(() => {
    const act = this.action();
    const st = this.step();
    const image = act?.voucherImage ?? st?.voucherImage;
    if (!image || !st) {
      return null;
    }
    const label = act?.voucherLabel ?? st.voucherLabel ?? 'Voucher Yape / Plin preparado';
    return {
      image,
      label,
      operation: this.extractOperationCode(label, st),
      stepTitle: st.title,
    };
  });
  protected readonly preparedVouchers = computed<readonly VoucherInfo[]>(() => {
    const seen = new Set<string>();
    const list: VoucherInfo[] = [];
    for (const st of this.steps()) {
      if (st.voucherImage && !seen.has(st.voucherImage)) {
        seen.add(st.voucherImage);
        const label = st.voucherLabel ?? st.title;
        list.push({
          image: st.voucherImage,
          label,
          operation: this.extractOperationCode(label, st),
          stepTitle: st.title,
        });
      }
      for (const act of st.actions) {
        if (act.voucherImage && !seen.has(act.voucherImage)) {
          seen.add(act.voucherImage);
          const label = act.voucherLabel ?? st.title;
          list.push({
            image: act.voucherImage,
            label,
            operation: this.extractOperationCode(label, st),
            stepTitle: st.title,
          });
        }
      }
    }
    if (list.length > 0 && !seen.has('/assets/demo/vouchers/pos-bodega-voucher.png')) {
      list.push({
        image: '/assets/demo/vouchers/pos-bodega-voucher.png',
        label: 'Voucher POS · S/ 143.19 · OP-POS-90412',
        operation: 'OP-POS-90412',
        stepTitle: 'Respaldo POS',
      });
    }
    return list;
  });

  protected readonly automationKey = computed(() => {
    const step = this.step();
    const action = this.action();
    return step && action ? `${step.id}.${action.id}` : null;
  });
  protected readonly actionRoute = computed(() => {
    const key = this.automationKey();
    const navigation = key ? this.automation()[key]?.find((op) => op.op === 'navigate') : null;
    if (navigation?.op === 'navigate') {
      return navigation.url;
    }
    const step = this.step();
    return step?.window === this.actionWindow() ? step?.route : undefined;
  });

  protected readonly hasAutomation = computed(() => {
    const key = this.automationKey();
    return key !== null && this.actionWindow() !== 'preparacion' && this.automation()[key] !== undefined;
  });
  protected readonly canNext = computed(() => {
    const step = this.step();
    if (!step) {
      return false;
    }
    const items = this.visibleItems();
    return this.actionIndex() < step.actions.length - 1 || this.trackPosition() < items.length - 1;
  });
  protected readonly canPrev = computed(() => this.trackPosition() > 0 || this.actionIndex() > 0);
  protected readonly progressPercent = computed(() => {
    const items = this.visibleItems();
    return items.length === 0 ? 0 : Math.round(((this.trackPosition() + 1) / items.length) * 100);
  });
  protected readonly groups = computed<StepGroup[]>(() => {
    const result: StepGroup[] = [];
    this.visibleItems().forEach((item) => {
      const last = result[result.length - 1];
      if (last && last.section === item.step.section) {
        last.items.push(item);
      } else {
        result.push({ section: item.step.section, items: [item] });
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
    const targetMin = Math.floor(TARGET_DEMO_SECONDS / 60);
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')} / ${String(targetMin).padStart(2, '0')}:00`;
  });
  protected readonly timerPace = computed(() => {
    const seconds = this.elapsedSeconds();
    if (seconds >= TIMER_RED_AT_SECONDS) {
      return 'Cierre';
    }
    return seconds >= TIMER_AMBER_AT_SECONDS ? 'Recta final' : 'En ritmo';
  });
  protected readonly timerClass = computed(() => {
    const s = this.elapsedSeconds();
    if (s >= TIMER_RED_AT_SECONDS) {
      return 'border-red-300 bg-red-100 text-red-900';
    }
    if (s >= TIMER_AMBER_AT_SECONDS) {
      return 'border-amber-300 bg-amber-100 text-amber-900';
    }
    return 'border-emerald-ring bg-emerald-soft text-emerald';
  });

  /** Autofill status of the current action (manual-first until presenter clicks backup autofill). */
  protected readonly autofill = computed<AutofillView>(() => {
    const action = this.action();
    const fields = action?.fields ?? [];
    const state = this.remote.state();
    if (!this.hasAutomation()) {
      return {
        kind: 'manual',
        text: fields.length > 0 ? '✎ Manual · usa Copiar' : '✎ Acción manual',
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
        return { kind: 'ready', text: '✎ Modo manual (respaldo disponible)', manualFields: [] };
    }
  });

  /** Tab state the current action needs: a session role, or signed out for login screens. */
  protected readonly requiredState = computed<DemoTabState | null>(() => {
    const window = this.actionWindow();
    if (!window || window === 'preparacion') {
      return null;
    }
    const key = this.automationKey();
    const ops = key ? this.automation()[key] : undefined;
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
    const all = this.glossary();
    if (!query) {
      return all;
    }
    return all.filter(
      (t) =>
        normalizeDemoText(t.term).includes(query) ||
        normalizeDemoText(t.definition).includes(query),
    );
  });

  private startedAt: number | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private healthTimer: ReturnType<typeof setInterval> | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private healthInFlight = false;

  constructor() {
    effect(() => syncNativeDialogOpen(this.stepListDialog()?.nativeElement, this.listOpen()));
    effect(() =>
      syncNativeDialogOpen(this.confirmDialog()?.nativeElement, this.confirmRequest() !== null),
    );
    effect(() => syncNativeDialogOpen(this.keyDialog()?.nativeElement, this.keyDialogOpen()));
    effect(() => syncNativeDialogOpen(this.guideDialog()?.nativeElement, this.guideDialogOpen()));
    effect(() => syncNativeDialogOpen(this.voucherDialog()?.nativeElement, this.modalVoucher() !== null));
  }

  ngOnInit(): void {
    this.remote.start();
    this.pingHealth();
    this.healthTimer = setInterval(() => this.pingHealth(), DEMO_HEALTH_INTERVAL_MS);
    this.resetTimer();
    this.tickTimer = setInterval(() => {
      if (this.startedAt !== null) {
        this.elapsedSeconds.set(Math.floor((Date.now() - this.startedAt) / 1000));
      }
    }, 1000);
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

  // ---------- Tabs & Navigation ----------

  protected selectTab(tab: ConsoleTab): void {
    this.view.set('paso');
    if (tab === 'glossary') {
      this.activeTab.set('glossary');
      this.listOpen.set(false);
      return;
    }
    const previousTrack = this.track();
    this.activeTab.set(tab);
    if (previousTrack !== tab) {
      this.remote.cancel();
      const items = this.visibleItems();
      if (items.length > 0) {
        this.setPointer(items[0].globalIndex, 0);
      }
    }
  }

  protected toggleList(): void {
    this.listOpen.set(true);
  }

  protected closeList(): void {
    if (!this.listOpen()) {
      return;
    }
    this.listOpen.set(false);
    syncNativeDialogOpen(this.stepListDialog()?.nativeElement, false);
    this.listTrigger()?.nativeElement.focus();
  }

  protected toggleTermChip(chip: string): void {
    this.activeTermChip.update((current) => (current === chip ? null : chip));
  }

  /**
   * Advances to the next action (or next step in the active track) WITHOUT auto-filling.
   * Entering a higher step saves its restore point when the demo key is valid.
   */
  next(): void {
    const step = this.step();
    if (!step) {
      return;
    }
    this.remote.cancel();
    if (this.actionIndex() < step.actions.length - 1) {
      this.setPointer(this.index(), this.actionIndex() + 1);
      return;
    }
    const items = this.visibleItems();
    const nextItem = items[this.trackPosition() + 1];
    if (nextItem) {
      this.setPointer(nextItem.globalIndex, 0);
      if (this.hasValidKey()) {
        this.saveCheckpoint(nextItem.globalIndex);
      }
    }
  }

  /** Moves the pointer back one action (or to the previous step's last action) without automation. */
  prev(): void {
    if (this.steps().length === 0) {
      return;
    }
    this.remote.cancel();
    if (this.actionIndex() > 0) {
      this.setPointer(this.index(), this.actionIndex() - 1);
      return;
    }
    const prevItem = this.visibleItems()[this.trackPosition() - 1];
    if (prevItem) {
      this.setPointer(prevItem.globalIndex, Math.max(0, prevItem.step.actions.length - 1));
    }
  }

  /**
   * Jumps to a step chosen from the step list (first action, no automation). Jumping forward
   * saves the target step's restore point, like entering it with "Siguiente".
   *
   * @param target Global step index to show.
   */
  jump(target: number): void {
    const allSteps = this.steps();
    if (allSteps.length === 0) {
      return;
    }
    const clamped = Math.min(Math.max(target, 0), Math.max(0, allSteps.length - 1));
    const current = this.index();
    const targetStep = allSteps[clamped];
    if (targetStep) {
      this.activeTab.set(targetStep.extraOnly ? 'extra' : 'main');
    }
    this.view.set('paso');
    this.remote.cancel();
    this.setPointer(clamped, 0);
    if (clamped > current && this.hasValidKey()) {
      this.saveCheckpoint(clamped);
    }
    this.closeList();
  }

  /** Explicitly navigates the visible app tab to the current step's route. */
  openViewInTab(): void {
    const route = this.actionRoute();
    const win = this.actionWindow();
    if (!route || !win || win === 'preparacion') {
      return;
    }
    this.remote.run(`${this.step()?.id}.open-view`, win, [{ op: 'navigate', url: route }]);
  }

  /** Explicitly runs the backup autofill for the current action. */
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
      if (this.listOpen()) {
        event.preventDefault();
        this.closeList();
        return;
      }
      this.guideDialogOpen.set(false);
      this.modalVoucher.set(null);
      return;
    }
    if (
      this.view() !== 'paso' ||
      this.activeTab() === 'glossary' ||
      this.listOpen() ||
      this.restoring() ||
      this.confirmRequest() !== null ||
      this.keyDialogOpen() ||
      this.guideDialogOpen() ||
      this.modalVoucher() !== null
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
    const ops = key ? this.automation()[key] : undefined;
    if (!window || !key || !ops || window === 'preparacion') {
      this.remote.cancel();
      return;
    }
    this.remote.run(key, window, ops);
  }

  private setPointer(stepIndex: number, actionIndex: number): void {
    if (this.index() !== stepIndex) {
      this.activeTermChip.set(null);
    }
    this.index.set(stepIndex);
    this.actionIndex.set(actionIndex);
    if (this.step()?.window === 'preparacion') {
      this.resetTimer();
    } else if (this.track() === 'extra') {
      this.startedAt = null;
    } else if (this.startedAt === null) {
      this.resetTimer();
    }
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
      return Math.min(Math.max(parsed, 0), Math.max(0, this.injectedSteps.length - 1));
    } catch {
      return 0;
    }
  }

  private readStoredActionIndex(): number {
    try {
      const raw = localStorage.getItem(DEMO_ACTION_STORAGE_KEY);
      const parsed = raw === null ? 0 : Number.parseInt(raw, 10);
      const actions = this.injectedSteps[this.readStoredIndex()]?.actions.length ?? 1;
      if (!Number.isFinite(parsed)) {
        return 0;
      }
      return Math.min(Math.max(parsed, 0), Math.max(0, actions - 1));
    } catch {
      return 0;
    }
  }

  private initialTrack(): 'main' | 'extra' {
    const step = this.injectedSteps[this.readStoredIndex()];
    return step?.extraOnly ? 'extra' : 'main';
  }

  // ---------- View & Media Modals ----------

  protected toggleView(): void {
    this.view.update((v) => (v === 'paso' ? 'guion' : 'paso'));
  }

  protected printScript(): void {
    window.print();
  }

  protected openGuideModal(): void {
    if (this.activeGuideImage()) {
      this.guideDialogOpen.set(true);
    }
  }

  protected openVoucherModal(voucher: VoucherInfo): void {
    this.modalVoucher.set(voucher);
  }

  protected toggleVouchersDrawer(): void {
    this.vouchersDrawerOpen.update((open) => !open);
  }

  protected isImageFailed(src: string): boolean {
    return this.failedImages().has(src);
  }

  protected markImageFailed(src: string): void {
    if (this.failedImages().has(src)) {
      return;
    }
    const next = new Set(this.failedImages());
    next.add(src);
    this.failedImages.set(next);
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
    this.startedAt = this.track() === 'main' && this.step()?.window !== 'preparacion' ? Date.now() : null;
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

  private extractOperationCode(label: string, step: DemoStep): string | null {
    const match = /OP-[A-Z0-9-]+/.exec(label);
    if (match) {
      return match[0];
    }
    for (const act of step.actions) {
      const opField = act.fields?.find((f) => /operaci[oó]n/i.test(f.label));
      if (opField) {
        return opField.value;
      }
    }
    return null;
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
      next: (payload) => {
        this.healthInFlight = false;
        this.serverState.set('ready');
        const health = payload as { operationalDate?: string; fixedClock?: boolean } | null;
        const opDate = health?.operationalDate;
        this.fixedClock.set(health?.fixedClock ?? null);
        if (opDate && /^\d{4}-\d{2}-\d{2}/.test(opDate)) {
          this.healthOperationalDate.set(opDate.slice(0, 10));
        }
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
        this.activeTab.set('main');
        if (this.index() !== 0 && this.steps().length > 1) {
          this.setPointer(1, 0);
          if (this.hasValidKey()) {
            this.saveCheckpoint(1, true);
          }
        } else {
          this.setPointer(this.index(), 0);
        }
        this.resetTimer();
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
