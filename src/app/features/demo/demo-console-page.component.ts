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
import { extractErrorMessage, formatDateDDMMYYYY } from '../../core/utils/format.util';
import { syncNativeDialogOpen } from '../../shared/utils/dialog.util';
import {
  DemoApiService,
  demoCheckpointName,
  DemoCheckpoint,
  DemoRestoreResult,
  DemoStatus,
} from './demo-api.service';
import { DemoStep, DemoWindow } from './demo-script.model';
import { DEMO_SCRIPT } from './demo-script';
import { DemoSyncService } from './demo-sync.service';

/** Steps rendered by the console; overridable in tests. */
export const DEMO_STEPS = new InjectionToken<readonly DemoStep[]>('DEMO_STEPS', {
  providedIn: 'root',
  factory: () => DEMO_SCRIPT,
});

/** localStorage key remembering the current step index. */
export const DEMO_STEP_STORAGE_KEY = 'credi_demo_step';

/** Interval between health pings that keep the Render instance awake. */
export const DEMO_HEALTH_INTERVAL_MS = 30_000;

type ServerState = 'ready' | 'waking' | 'offline';
type KeyState = 'none' | 'checking' | 'valid' | 'invalid' | 'disabled' | 'throttled' | 'error';
type ViewMode = 'paso' | 'guion';
type ToastKind = 'ok' | 'warn';
type DemoErrorKind = 'invalid' | 'disabled' | 'notfound' | 'throttled' | 'other';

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

const WINDOW_LABELS: Record<DemoWindow, string> = {
  preparacion: 'Preparación',
  tienda: 'Tienda',
  cliente: 'Cliente (incógnito)',
  admin: 'Admin',
};

const WINDOW_CLASSES: Record<DemoWindow, string> = {
  preparacion: 'bg-slate-200 text-slate-900',
  tienda: 'bg-emerald-soft text-emerald',
  cliente: 'bg-indigo-100 text-indigo-900',
  admin: 'bg-amber-100 text-amber-900',
};

/**
 * Hidden presenter console (/demo): step-by-step live demo script with restore points.
 * Meant for a phone or second window, never the projected screen.
 */
@Component({
  selector: 'app-demo-console-page',
  standalone: true,
  template: `
    <div class="min-h-dvh bg-paper text-ink print:bg-white">
      <header
        class="sticky top-0 z-30 bg-white border-b border-border px-3 py-2 print:hidden"
        data-testid="demo-header"
      >
        <div class="mx-auto max-w-3xl flex flex-wrap items-center gap-2">
          <h1 class="text-base font-extrabold mr-auto">Credi · Guion</h1>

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
              class="min-h-[44px] px-3 rounded-[10px] border border-border bg-white text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
            >
              Despertar servidor
            </button>
          }

          <button
            type="button"
            (click)="resetTimer()"
            data-testid="demo-timer"
            class="min-h-[44px] min-w-[44px] px-2 rounded-[10px] text-xs font-mono tabular-nums text-slate hover:bg-slate-100"
            title="Tiempo total. Toca para reiniciar."
            [attr.aria-label]="'Tiempo total ' + elapsedLabel() + '. Tocar para reiniciar.'"
          >
            {{ elapsedLabel() }}
          </button>
        </div>

        <div class="mx-auto max-w-3xl flex flex-wrap items-center gap-2 mt-1">
          <button
            type="button"
            (click)="openKeyDialog()"
            data-testid="demo-key-btn"
            class="min-h-[44px] px-3 rounded-[10px] border text-sm font-semibold"
            [class]="keyButtonClass()"
          >
            Clave demo: {{ keyStateLabel() }}
          </button>

          @if (status(); as st) {
            <p class="text-xs text-slate" data-testid="demo-status-line">
              <span class="font-bold" data-testid="demo-system-date">{{
                formatDate(st.systemDate)
              }}</span>
              · {{ st.counts.clients }} clientes · {{ st.counts.purchases }} compras ·
              {{ st.counts.payments }} pagos
            </p>
          }

          <div class="ml-auto flex gap-2">
            <button
              type="button"
              (click)="listOpen.set(true)"
              data-testid="demo-list-btn"
              class="min-h-[44px] px-3 rounded-[10px] border border-border bg-white text-sm font-semibold hover:bg-slate-50"
            >
              Pasos
            </button>
            <button
              type="button"
              (click)="toggleView()"
              data-testid="demo-view-toggle"
              [attr.aria-pressed]="view() === 'guion'"
              class="min-h-[44px] px-3 rounded-[10px] border border-border text-sm font-semibold"
              [class]="view() === 'guion' ? 'bg-emerald text-white' : 'bg-white hover:bg-slate-50'"
            >
              Guion completo
            </button>
          </div>
        </div>

        @if (keyMessage(); as msg) {
          <p
            class="mx-auto max-w-3xl mt-1 text-xs font-semibold text-red-800"
            role="alert"
            data-testid="demo-key-message"
          >
            {{ msg }}
          </p>
        }
      </header>

      <main class="mx-auto max-w-3xl px-3 pt-3 pb-44 print:pb-0 print:px-0">
        @if (view() === 'paso') {
          @if (step(); as s) {
            <article class="credi-card p-4 sm:p-5" data-testid="demo-step-card">
              <div class="flex flex-wrap items-center gap-2 text-xs">
                <span class="font-extrabold text-emerald" data-testid="demo-step-counter">
                  Paso {{ index() }} de {{ lastIndex() }}
                </span>
                <span class="text-slate" data-testid="demo-step-section">{{ s.section }}</span>
                <span
                  class="rounded-full px-2.5 py-0.5 font-bold"
                  [class]="windowClass(s.window)"
                  data-testid="demo-step-window"
                  >{{ windowLabel(s.window) }}</span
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

              <h2 class="mt-2 text-2xl font-extrabold leading-tight" data-testid="demo-step-title">
                {{ s.title }}
              </h2>

              @if (s.route) {
                <p class="mt-2 text-sm text-slate">
                  Ruta:
                  <code
                    class="font-mono bg-slate-100 rounded px-1.5 py-0.5 text-ink"
                    data-testid="demo-step-route"
                    >{{ s.route }}</code
                  >
                </p>
              }

              @if (s.login; as lg) {
                <div
                  class="mt-3 rounded-[10px] border border-border bg-slate-50 p-3 text-sm"
                  data-testid="demo-step-login"
                >
                  <p class="text-xs font-bold uppercase tracking-wide text-slate">
                    Ingreso · {{ lg.profile }}
                  </p>
                  <div class="mt-1 flex items-center gap-2">
                    <span class="w-16 text-slate">Usuario</span>
                    <code class="font-mono font-bold break-all" data-testid="demo-login-user">{{
                      lg.user
                    }}</code>
                    <button
                      type="button"
                      (click)="copy(lg.user, 'Usuario')"
                      data-testid="demo-copy-user"
                      class="ml-auto min-h-[44px] px-3 rounded-[10px] border border-border bg-white text-xs font-semibold hover:bg-slate-100"
                      aria-label="Copiar usuario"
                    >
                      Copiar
                    </button>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="w-16 text-slate">Clave</span>
                    <code class="font-mono font-bold break-all" data-testid="demo-login-password">{{
                      lg.password
                    }}</code>
                    <button
                      type="button"
                      (click)="copy(lg.password, 'Clave')"
                      data-testid="demo-copy-password"
                      class="ml-auto min-h-[44px] px-3 rounded-[10px] border border-border bg-white text-xs font-semibold hover:bg-slate-100"
                      aria-label="Copiar clave"
                    >
                      Copiar
                    </button>
                  </div>
                </div>
              }

              <section class="mt-4" aria-labelledby="demo-hacer">
                <h3 id="demo-hacer" class="text-xs font-extrabold tracking-wider text-emerald">
                  HACER
                </h3>
                <ol class="mt-1 list-decimal pl-5 space-y-1 text-base" data-testid="demo-actions">
                  @for (action of s.actions; track $index) {
                    <li>{{ action }}</li>
                  }
                </ol>
              </section>

              <section class="mt-4" aria-labelledby="demo-mostrar">
                <h3 id="demo-mostrar" class="text-xs font-extrabold tracking-wider text-emerald">
                  MOSTRAR
                </h3>
                <ul class="mt-1 space-y-1" data-testid="demo-show">
                  @for (item of s.show; track $index) {
                    <li class="text-xl font-extrabold leading-snug">{{ item }}</li>
                  }
                </ul>
              </section>

              <section class="mt-4" aria-labelledby="demo-decir">
                <h3 id="demo-decir" class="text-xs font-extrabold tracking-wider text-emerald">
                  DECIR
                </h3>
                <blockquote
                  class="mt-1 border-l-4 border-emerald pl-3 italic text-lg"
                  data-testid="demo-say"
                >
                  “{{ s.say }}”
                </blockquote>
              </section>

              @if (s.ifAsked && s.ifAsked.length > 0) {
                <details class="mt-4 rounded-[10px] border border-border" data-testid="demo-if-asked">
                  <summary class="min-h-[44px] px-3 py-3 cursor-pointer text-sm font-bold">
                    Si preguntan
                  </summary>
                  <ul class="px-3 pb-3 list-disc pl-8 space-y-1 text-sm">
                    @for (answer of s.ifAsked; track $index) {
                      <li>{{ answer }}</li>
                    }
                  </ul>
                </details>
              }

              @if (s.covers && s.covers.length > 0) {
                <ul class="mt-4 flex flex-wrap gap-1.5" data-testid="demo-covers" aria-label="Cubre">
                  @for (c of s.covers; track $index) {
                    <li class="rounded-full bg-slate-100 text-slate-900 px-2.5 py-0.5 text-xs font-semibold">
                      {{ c }}
                    </li>
                  }
                </ul>
              }
            </article>

            <section class="mt-3 credi-card p-3" aria-label="Restauración">
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  (click)="askRepeat()"
                  [disabled]="!canRepeat()"
                  data-testid="demo-repeat-btn"
                  class="min-h-[44px] px-4 rounded-[10px] border border-border bg-white text-sm font-bold hover:bg-slate-50 disabled:opacity-50"
                >
                  ↺ Repetir este paso
                </button>
                <button
                  type="button"
                  (click)="askReset()"
                  [disabled]="!hasValidKey()"
                  data-testid="demo-reset-btn"
                  class="min-h-[44px] px-4 rounded-[10px] border border-red-300 bg-white text-sm font-bold text-red-800 hover:bg-red-50 disabled:opacity-50"
                >
                  Reiniciar demo
                </button>
              </div>
              <p class="mt-2 text-xs text-slate" data-testid="demo-restore-hint">
                {{ restoreHint() }}
              </p>
            </section>
          } @else {
            <p class="credi-card p-4 text-sm" data-testid="demo-empty">
              No hay pasos en el guion.
            </p>
          }
        } @else {
          <section aria-label="Guion completo" data-testid="demo-full-script">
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
                    · ≈ {{ s.minutes }} min
                  </p>
                  <h3 class="text-base font-extrabold">{{ s.title }}</h3>
                  <p class="mt-1 text-xs font-extrabold text-emerald">HACER</p>
                  <ol class="list-decimal pl-5">
                    @for (action of s.actions; track $index) {
                      <li>{{ action }}</li>
                    }
                  </ol>
                  <p class="mt-1 text-xs font-extrabold text-emerald">MOSTRAR</p>
                  <ul class="list-disc pl-5 font-bold">
                    @for (item of s.show; track $index) {
                      <li>{{ item }}</li>
                    }
                  </ul>
                  <p class="mt-1 text-xs font-extrabold text-emerald">DECIR</p>
                  <p class="italic">“{{ s.say }}”</p>
                </li>
              }
            </ol>
          </section>
        }
      </main>

      @if (view() === 'paso') {
        <nav
          class="fixed inset-x-0 bottom-0 z-30 bg-white border-t border-border px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] print:hidden"
          aria-label="Navegación del guion"
        >
          <div class="mx-auto max-w-3xl flex gap-2">
            <button
              type="button"
              (click)="prev()"
              [disabled]="index() <= 0"
              data-testid="demo-prev-btn"
              class="flex-1 min-h-[56px] rounded-[12px] border border-border bg-white text-lg font-extrabold hover:bg-slate-50 disabled:opacity-40"
            >
              <span aria-hidden="true">◀</span> Anterior
            </button>
            <button
              type="button"
              (click)="next()"
              [disabled]="index() >= lastIndex()"
              data-testid="demo-next-btn"
              class="flex-1 min-h-[56px] rounded-[12px] bg-emerald text-white text-lg font-extrabold hover:bg-emerald-hover disabled:opacity-40"
            >
              Siguiente <span aria-hidden="true">▶</span>
            </button>
          </div>
        </nav>
      }

      @if (toast(); as t) {
        <div
          class="fixed left-1/2 -translate-x-1/2 bottom-28 z-40 max-w-[92vw] rounded-[10px] px-4 py-2 text-sm font-semibold shadow-lg print:hidden"
          [class]="t.kind === 'ok' ? 'bg-emerald text-white' : 'bg-amber-100 text-amber-900 border border-amber-300'"
          role="status"
          aria-live="polite"
          data-testid="demo-toast"
        >
          {{ t.text }}
        </div>
      }

      @if (listOpen()) {
        <div class="fixed inset-0 z-40 print:hidden" data-testid="demo-list-panel">
          <button
            type="button"
            class="absolute inset-0 bg-black/50 cursor-default"
            (click)="listOpen.set(false)"
            aria-label="Cerrar lista de pasos"
            tabindex="-1"
          ></button>
          <aside
            class="absolute right-0 top-0 h-full w-full max-w-sm bg-white shadow-xl flex flex-col"
            aria-label="Lista de pasos"
          >
            <div class="flex items-center justify-between px-3 py-2 border-b border-border">
              <h2 class="text-base font-extrabold">Pasos</h2>
              <button
                type="button"
                (click)="listOpen.set(false)"
                data-testid="demo-list-close"
                class="min-h-[44px] px-3 rounded-[10px] text-sm font-semibold hover:bg-slate-100"
              >
                Cerrar
              </button>
            </div>
            <ol class="flex-1 overflow-y-auto">
              @for (s of steps; track s.id; let i = $index) {
                <li>
                  <button
                    type="button"
                    (click)="jump(i)"
                    [attr.data-testid]="'demo-list-item-' + i"
                    [attr.aria-current]="i === index() ? 'step' : null"
                    class="w-full min-h-[44px] text-left px-3 py-2 flex items-center gap-2 border-b border-border hover:bg-slate-50"
                    [class.bg-emerald-soft]="i === index()"
                  >
                    <span class="w-7 text-xs font-mono text-slate shrink-0">{{ i }}</span>
                    <span class="flex-1 text-sm font-semibold">{{ s.title }}</span>
                    @if (s.optional) {
                      <span class="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-[11px] font-bold"
                        >Opcional</span
                      >
                    }
                    @if (hasCheckpoint(i)) {
                      <span
                        class="text-[11px] font-bold text-emerald"
                        [attr.data-testid]="'demo-list-saved-' + i"
                        title="Hay un punto de restauración"
                        >● Punto</span
                      >
                    }
                  </button>
                </li>
              }
            </ol>
          </aside>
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
  protected readonly steps = inject(DEMO_STEPS);

  private readonly confirmDialog = viewChild<ElementRef<HTMLDialogElement>>('confirmDialog');
  private readonly keyDialog = viewChild<ElementRef<HTMLDialogElement>>('keyDialog');

  protected readonly index = signal(this.readStoredIndex());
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
  protected readonly apiKey = this.api.key;

  protected readonly lastIndex = computed(() => Math.max(0, this.steps.length - 1));
  protected readonly step = computed<DemoStep | null>(() => this.steps[this.index()] ?? null);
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

  /** Moves to the next step. */
  next(): void {
    this.moveTo(this.index() + 1);
  }

  /** Moves to the previous step. */
  prev(): void {
    this.moveTo(this.index() - 1);
  }

  /**
   * Jumps to a step chosen from the step list.
   *
   * @param target Step index to show.
   */
  jump(target: number): void {
    this.moveTo(target);
    this.listOpen.set(false);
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
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.next();
    } else if (event.key === 'ArrowLeft') {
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

  private moveTo(target: number): void {
    if (this.steps.length === 0) {
      return;
    }
    const clamped = Math.min(Math.max(target, 0), this.lastIndex());
    const current = this.index();
    if (clamped === current) {
      return;
    }
    this.setIndex(clamped);
    if (clamped > current && this.hasValidKey()) {
      this.saveCheckpoint(clamped);
    }
  }

  private setIndex(value: number): void {
    this.index.set(value);
    try {
      localStorage.setItem(DEMO_STEP_STORAGE_KEY, String(value));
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

  protected formatDate(iso: string): string {
    return formatDateDDMMYYYY(iso);
  }

  protected hasCheckpoint(i: number): boolean {
    return this.checkpointNames().has(demoCheckpointName(i));
  }

  protected resetTimer(): void {
    this.startedAt = Date.now();
    this.elapsedSeconds.set(0);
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
      next: (result) => this.finishRestore(name, result),
      error: (err: unknown) => this.failRestore(err),
    });
  }

  private runReset(): void {
    this.restoring.set(true);
    this.api.reset().subscribe({
      next: (result) => {
        this.finishRestore('reset', result);
        if (this.index() !== 0 && this.steps.length > 1) {
          this.setIndex(1);
          if (this.hasValidKey()) {
            this.saveCheckpoint(1, true);
          }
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
