import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { StoreClientsApiService } from '../../../core/api/store-clients-api.service';
import { StoreOperationsApiService } from '../../../core/api/store-operations-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { OperationalClockService } from '../../../core/clock/operational-clock.service';
import {
  ClientDetail,
  ClientSummary,
  CurrencyCode,
  InstallmentScheduleItem,
  InstallmentSimulationRequest,
  InstallmentSimulationResponse,
  RatePeriod,
  RateType,
} from '../../../core/models/domain.models';
import { OfflineConnectivityService } from '../../../core/offline/offline-connectivity.service';
import {
  calculateCashFlowTcea,
  simulateOfflineFinancialPlan,
} from '../../../core/offline/offline-financial.util';
import {
  computePreviewRates,
  extractErrorMessage,
  formatCurrency,
  formatDateDDMMYYYY,
  formatRatePercent,
  toDecimalRate,
  toPercentRate,
} from '../../../core/utils/format.util';
import { FieldHelpComponent } from '../../../shared/components/field-help/field-help.component';
import { OutlineIconComponent } from '../../../shared/components/outline-icon/outline-icon.component';
import { ShellLayoutComponent } from '../../../shared/components/shell-layout/shell-layout.component';
import { UiStateComponent } from '../../../shared/components/ui-state/ui-state.component';
import {
  formatShortDateDDMM,
  resolveCyclePreview,
} from '../../../shared/utils/ops-format.util';

const DAYS_1_TO_28 = Array.from({ length: 28 }, (_, index) => index + 1);
const DAYS_1_TO_30 = Array.from({ length: 30 }, (_, index) => index + 1);

/**
 * Screen 6: French-Method Installment Simulator matching Figure 6, Table 26 help, and offline 360/30 engine.
 */
@Component({
  selector: 'app-simulator-page',
  standalone: true,
  imports: [
    FormsModule,
    OutlineIconComponent,
    ShellLayoutComponent,
    FieldHelpComponent,
    UiStateComponent,
  ],
  template: `
    <app-shell-layout pageTitle="Simulación de cuotas" contextSubtitle="Método francés vencido">
      <!-- Top Back Bar & Title -->
      <div class="flex items-center gap-3 mb-5">
        <button
          type="button"
          (click)="navigateBack()"
          aria-label="Volver a la pantalla anterior"
          data-testid="simulator-back-btn"
          class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] border border-border bg-white text-ink hover:bg-gray-50"
        >
          <app-outline-icon name="back" [size]="20"></app-outline-icon>
        </button>
        <div>
          <p class="text-xs font-medium text-muted">Método francés vencido</p>
          <h1 class="text-2xl font-extrabold text-ink tracking-tight">Simulación de cuotas</h1>
        </div>
      </div>

      @if (clientsState() === 'loading') {
        <app-ui-state mode="loading" title="Cargando condiciones de clientes..." testIdPrefix="simulator-init" />
      } @else if (clientsState() === 'error') {
        <app-ui-state
          mode="error"
          title="No se pudo inicializar el simulador"
          [message]="clientsError()"
          testIdPrefix="simulator-init"
          (action)="loadClientsAndQuery()"
        />
      } @else {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Left Column: Simulation Inputs + Calculated Values -->
          <section class="lg:col-span-5 space-y-4">
            <div class="credi-card p-5 space-y-4">
              <!-- Cliente Selector -->
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="sim-client" class="text-sm font-bold text-ink">Cliente</label>
                  <app-field-help
                    title="Cliente"
                    description="Selecciona un cliente registrado para simular con su TEA, día de corte y día de pago, o elige Parámetros personalizados para probar condiciones antes de guardarlas."
                    fieldKey="sim-client"
                  />
                </div>
                <select
                  id="sim-client"
                  [ngModel]="selectedClientId()"
                  (ngModelChange)="onClientSelected($event)"
                  data-testid="simulator-client-select"
                  class="credi-input font-semibold"
                >
                  <option value="CUSTOM">Parámetros personalizados (simulación libre)</option>
                  @for (client of clients(); track client.id) {
                    <option [value]="client.id">
                      {{ client.fullName }} · {{ client.documentNumber }}
                    </option>
                  }
                </select>
                <p class="text-xs text-muted mt-1 tabular-nums" data-testid="simulator-condition-summary">
                  TEA {{ effectiveCompTeaLabel() }} · corte día {{ padDay(activeCutoffDay()) }}
                  · pago día {{ padDay(activePaymentDay()) }}.
                </p>
              </div>

              <!-- Custom Condition Controls (shown when CUSTOM or Screen 3 override is active) -->
              @if (selectedClientId() === 'CUSTOM' || usingOverrideParams()) {
                <div
                  data-testid="simulator-custom-params"
                  class="rounded-[10px] border border-border bg-paper p-3.5 space-y-3"
                >
                  <div class="flex items-center justify-between gap-2">
                    <p class="text-xs font-bold text-ink">
                      {{ selectedClientId() === 'CUSTOM' ? 'Parámetros personalizados' : 'Condiciones heredadas de ficha' }}
                    </p>
                    @if (usingOverrideParams() && selectedClientId() !== 'CUSTOM') {
                      <button
                        type="button"
                        (click)="resetToSavedClientConditions()"
                        data-testid="simulator-reset-client-cond-btn"
                        class="min-h-[44px] px-2 text-xs font-semibold text-emerald hover:underline"
                      >
                        Usar guardadas
                      </button>
                    }
                  </div>

                  <div class="grid grid-cols-2 gap-2.5">
                    <div>
                      <label for="sim-rate-type" class="block text-xs font-semibold text-slate mb-1">
                        Tipo tasa
                      </label>
                      <select
                        id="sim-rate-type"
                        [ngModel]="customRateType()"
                        (ngModelChange)="customRateType.set($event)"
                        data-testid="simulator-rate-type-select"
                        class="credi-input"
                      >
                        <option value="EFECTIVA">Efectiva</option>
                        <option value="NOMINAL">Nominal</option>
                      </select>
                    </div>
                    <div>
                      <label for="sim-rate-period" class="block text-xs font-semibold text-slate mb-1">
                        Plazo tasa
                      </label>
                      <select
                        id="sim-rate-period"
                        [ngModel]="customRatePeriod()"
                        (ngModelChange)="customRatePeriod.set($event)"
                        data-testid="simulator-rate-period-select"
                        class="credi-input"
                      >
                        <option value="ANUAL">Anual</option>
                        <option value="SEMESTRAL">Semestral</option>
                        <option value="TRIMESTRAL">Trimestral</option>
                        <option value="MENSUAL">Mensual</option>
                        <option value="QUINCENAL">Quincenal</option>
                        <option value="DIARIA">Diaria</option>
                      </select>
                    </div>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label for="sim-rate-percent" class="block text-xs font-semibold text-slate mb-1">
                        Tasa (%)
                      </label>
                      <input
                        id="sim-rate-percent"
                        type="number"
                        step="0.01"
                        min="0"
                        [ngModel]="customRatePercent()"
                        (ngModelChange)="customRatePercent.set(+$event)"
                        data-testid="simulator-rate-percent-input"
                        class="credi-input tabular-nums"
                      />
                    </div>
                    <div>
                      <label for="sim-cutoff-day" class="block text-xs font-semibold text-slate mb-1">
                        Corte día
                      </label>
                      <select
                        id="sim-cutoff-day"
                        [ngModel]="customCutoffDay()"
                        (ngModelChange)="customCutoffDay.set(+$event)"
                        data-testid="simulator-cutoff-day-select"
                        class="credi-input tabular-nums"
                      >
                        @for (d of days1To28; track d) {
                          <option [ngValue]="d">{{ padDay(d) }}</option>
                        }
                      </select>
                    </div>
                    <div>
                      <label for="sim-payment-day" class="block text-xs font-semibold text-slate mb-1">
                        Pago día
                      </label>
                      <select
                        id="sim-payment-day"
                        [ngModel]="customPaymentDay()"
                        (ngModelChange)="customPaymentDay.set(+$event)"
                        data-testid="simulator-payment-day-select"
                        class="credi-input tabular-nums"
                      >
                        @for (d of days1To30; track d) {
                          <option [ngValue]="d">{{ padDay(d) }}</option>
                        }
                      </select>
                    </div>
                  </div>
                </div>
              }

              <!-- Monto & Cuotas -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div class="flex items-center justify-between mb-1">
                    <label for="sim-amount" class="text-sm font-bold text-ink">Monto</label>
                    <app-field-help
                      title="Monto a financiar"
                      description="Importe al crédito en la moneda del cliente. Debe ser mayor a 0.00."
                      fieldKey="sim-amount"
                    />
                  </div>
                  <div class="credi-input-group">
                    <span class="credi-input-group-addon text-sm font-bold text-slate">
                      {{ currencySymbol() }}
                    </span>
                    <input
                      id="sim-amount"
                      type="number"
                      step="0.01"
                      min="1"
                      inputmode="decimal"
                      [ngModel]="amount()"
                      (ngModelChange)="amount.set(+$event)"
                      data-testid="simulator-amount-input"
                      class="credi-input-group-control font-bold tabular-nums"
                    />
                  </div>
                  <p class="text-xs mt-1 tabular-nums" [class.text-muted]="!exceedsAvailable()" [class.text-grace-text]="exceedsAvailable()">
                    @if (selectedClient(); as client) {
                      {{
                        exceedsAvailable()
                          ? 'Supera disponible (' + formatMoney(client.availableCredit, client.currency) + ').'
                          : '<= disponible (' + formatMoney(client.availableCredit, client.currency) + ').'
                      }}
                    } @else {
                      Línea de prueba: {{ formatMoney(customCreditLimit(), activeCurrency()) }}.
                    }
                  </p>
                </div>

                <div>
                  <div class="flex items-center justify-between mb-1">
                    <label for="sim-installments" class="text-sm font-bold text-ink">Cuotas</label>
                    <app-field-help
                      title="Número de cuotas"
                      description="Cantidad de cuotas mensuales iguales según el plazo máximo autorizado para el cliente."
                      fieldKey="sim-installments"
                    />
                  </div>
                  <select
                    id="sim-installments"
                    [ngModel]="installments()"
                    (ngModelChange)="installments.set(+$event)"
                    data-testid="simulator-installments-select"
                    class="credi-input font-bold tabular-nums"
                  >
                    @for (count of installmentOptions(); track count) {
                      <option [ngValue]="count">{{ count }}</option>
                    }
                  </select>
                  <p class="text-xs text-muted mt-1 tabular-nums">
                    Máximo {{ activeMaxInstallments() }}.
                  </p>
                </div>
              </div>

              <!-- Fecha de compra -->
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="sim-date" class="text-sm font-bold text-ink">Fecha de compra</label>
                  <app-field-help
                    title="Fecha de compra"
                    description="Determina si la compra entra antes o después de la hora de corte del mes y fija los días exactos de gracia hasta la primera fecha de pago."
                    fieldKey="sim-date"
                  />
                </div>
                <input
                  id="sim-date"
                  type="datetime-local"
                  step="1"
                  [ngModel]="purchaseDateTime()"
                  (ngModelChange)="onPurchaseDateChange($event)"
                  data-testid="simulator-date-input"
                  class="credi-input tabular-nums"
                />
                @if (!applyGracePeriod()) {
                  <p class="text-xs text-muted mt-1 tabular-nums" data-testid="simulator-cycle-hint">
                    Sin periodo de gracia: la primera cuota vence 1 mes despues de la fecha de compra.
                  </p>
                } @else if (cyclePreview(); as cycle) {
                  <p class="text-xs text-muted mt-1 tabular-nums" data-testid="simulator-cycle-hint">
                    {{
                      cycle.isAfterCutoff
                        ? 'Después del corte del mes · entra al ciclo del ' + cycle.cutoffDateDDMMYYYY + '.'
                        : 'Antes del corte del ' + cycle.cutoffDateDDMMYYYY + '.'
                    }}
                  </p>
                }
              </div>

              <label class="flex items-center gap-2.5 min-h-[44px] px-3 rounded-[10px] border border-border bg-paper/70 cursor-pointer text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  [ngModel]="applyGracePeriod()"
                  (ngModelChange)="onGraceToggle($event)"
                  data-testid="simulator-grace-toggle"
                  class="w-4 h-4 accent-emerald rounded border-border shrink-0"
                />
                <span>Aplicar dias de gracia del ciclo</span>
              </label>

              <button
                type="button"
                (click)="runSimulation()"
                [disabled]="simState() === 'loading'"
                data-testid="simulator-calculate-btn"
                class="credi-btn-primary w-full min-h-[46px]"
              >
                <app-outline-icon name="math" [size]="18"></app-outline-icon>
                <span>{{ simState() === 'loading' ? 'Calculando cronograma...' : 'Calcular cronograma' }}</span>
              </button>
            </div>

            <!-- Valores calculados -->
            @if (simulation(); as res) {
              <div class="credi-card p-5 space-y-3" data-testid="simulator-calculated-card">
                <h2 class="text-base font-extrabold text-ink">Valores calculados</h2>

                <div class="grid grid-cols-2 gap-2.5">
                  <div class="rounded-[10px] border border-border bg-paper p-3">
                    <p class="text-[11px] font-medium text-muted">Primera fecha de pago</p>
                    <p
                      data-testid="simulator-first-payment"
                      class="text-sm font-extrabold text-ink tabular-nums mt-0.5"
                    >
                      {{ formatDate(res.firstPaymentDate) }}
                    </p>
                  </div>
                  <div class="rounded-[10px] border border-border bg-paper p-3">
                    <p class="text-[11px] font-medium text-muted">Gracia total</p>
                    <p
                      data-testid="simulator-grace-days"
                      class="text-sm font-extrabold text-ink tabular-nums mt-0.5"
                    >
                      {{ !applyGracePeriod() && res.graceDays === 0 ? '0 dias (sin gracia)' : res.graceDays + ' días' }}
                    </p>
                  </div>
                  <div class="rounded-[10px] border border-border bg-paper p-3">
                    <p class="text-[11px] font-medium text-muted">TEM</p>
                    <p
                      data-testid="simulator-tem"
                      class="text-sm font-extrabold text-ink tabular-nums mt-0.5"
                    >
                      {{ simRateLabel(res, 'tem') }}
                    </p>
                  </div>
                  <div class="rounded-[10px] border border-border bg-paper p-3">
                    <p class="text-[11px] font-medium text-muted">TCEA</p>
                    <p
                      data-testid="simulator-tcea"
                      class="text-sm font-extrabold text-ink tabular-nums mt-0.5"
                    >
                      {{ simRateLabel(res, 'tcea') }}
                    </p>
                  </div>
                  <div class="rounded-[10px] border border-border bg-paper p-3">
                    <p class="text-[11px] font-medium text-muted">
                      {{ applyGracePeriod() ? "P' tras la gracia" : 'Capital inicial' }}
                    </p>
                    <p
                      data-testid="simulator-capitalized-principal"
                      class="text-sm font-extrabold text-ink tabular-nums mt-0.5"
                    >
                      {{ formatMoney(res.capitalizedPrincipal, activeCurrency()) }}
                    </p>
                  </div>
                </div>

                <div class="rounded-[10px] border border-emerald bg-emerald-soft/60 px-4 py-3 flex items-center justify-between gap-2">
                  <span class="text-sm font-semibold text-emerald">Cuota constante (R)</span>
                  <span
                    data-testid="simulator-constant-installment"
                    class="text-lg font-extrabold text-emerald tabular-nums"
                  >
                    {{ formatMoney(res.constantInstallment, activeCurrency()) }}
                  </span>
                </div>
              </div>
            }
          </section>

          <!-- Right Column: Formula Box + Schedule + Confirm Action -->
          <section class="lg:col-span-7 space-y-4">
            @if (simState() === 'loading') {
              <app-ui-state mode="loading" title="Calculando método francés..." testIdPrefix="simulator-result" />
            } @else if (simState() === 'error') {
              <app-ui-state
                mode="error"
                title="No se pudo calcular la simulación"
                [message]="simError()"
                testIdPrefix="simulator-result"
                (action)="runSimulation()"
              />
            } @else if (simulation(); as res) {
              @if (usedOfflineEngine()) {
                <div
                  role="status"
                  data-testid="simulator-offline-badge"
                  class="rounded-[10px] border border-grace-border bg-grace-bg px-3.5 py-2 flex items-center gap-2 text-xs font-semibold text-grace-text"
                >
                  <app-outline-icon name="disconnected" [size]="15"></app-outline-icon>
                  <span>Calculado sin conexion con motor local 360/30</span>
                </div>
              }

              <!-- Formula Summary Box -->
              <div
                data-testid="simulator-formula-box"
                class="credi-card p-4 bg-paper text-xs text-slate leading-relaxed tabular-nums font-medium"
              >
                {{ formatFormulaSummary(res) }}
              </div>

              <!-- Cronograma Card -->
              <div class="credi-card p-5 space-y-3" data-testid="simulator-schedule-list">
                <h2 class="text-base font-extrabold text-ink">Cronograma</h2>

                <!-- Grace Period Row (omitted in zero-grace mode) -->
                @if (graceRow()) {
                  <div
                    data-testid="simulator-grace-row"
                    class="rounded-[10px] border border-grace-border bg-grace-bg p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p class="text-sm font-bold text-ink tabular-nums">
                        Gracia · {{ formatShortDate(purchaseDateTime()) }} -&gt; {{ graceEndShortDate() }}
                      </p>
                      <p class="text-xs text-grace-text tabular-nums mt-0.5">
                        Saldo {{ amount().toFixed(2) }} -&gt; {{ res.capitalizedPrincipal.toFixed(2) }}
                      </p>
                    </div>
                    <div class="text-right shrink-0">
                      <p class="text-sm font-extrabold text-grace-text tabular-nums">
                        + {{ graceInterestAmount().toFixed(2) }}
                      </p>
                      <p class="text-[11px] text-grace-text">sin pago</p>
                    </div>
                  </div>
                }

                <!-- Installment Rows -->
                @for (row of installmentRows(); track row.period) {
                  <div
                    [attr.data-testid]="'simulator-installment-row-' + row.period"
                    class="rounded-[10px] border border-border bg-white p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p class="text-sm font-bold text-ink tabular-nums">
                        Cuota {{ row.period }} · {{ formatDate(row.dueDate) }}
                      </p>
                      <p class="text-xs text-slate tabular-nums mt-0.5">
                        Interés {{ row.interest.toFixed(2) }} · Amort. {{ row.amortization.toFixed(2) }}
                      </p>
                    </div>
                    <div class="text-right shrink-0">
                      <p class="text-sm font-extrabold text-ink tabular-nums">
                        {{ formatMoney(row.payment, activeCurrency()) }}
                      </p>
                      <p class="text-[11px] text-muted tabular-nums">
                        Saldo {{ row.balance.toFixed(2) }}
                      </p>
                    </div>
                  </div>
                }

                <!-- Totals Footer -->
                <div class="pt-3 border-t border-border space-y-1">
                  <div
                    data-testid="simulator-total-summary"
                    class="flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-ink tabular-nums"
                  >
                    <span>Total a pagar · intereses</span>
                    <span>
                      {{ formatMoney(res.totalPayable, activeCurrency()) }} ·
                      {{ formatMoney(res.totalInterest, activeCurrency()) }}
                    </span>
                  </div>
                  <p class="text-xs text-muted">
                    La última cuota se ajusta para cerrar el saldo en 0.00.
                  </p>
                </div>
              </div>

              <!-- Confirmation / Navigation Actions -->
              @if (exceedsAvailable() && selectedClient()) {
                <div
                  role="alert"
                  data-testid="simulator-credit-warning"
                  class="rounded-[10px] border border-danger-border bg-danger-bg p-3 flex items-start gap-2 text-xs text-danger font-medium"
                >
                  <app-outline-icon name="warning" [size]="16" class="shrink-0 mt-0.5"></app-outline-icon>
                  <span>
                    El monto simulado supera el disponible actual del cliente; ajusta la compra antes de registrarla en caja.
                  </span>
                </div>
              }

              <div class="flex flex-col sm:flex-row gap-3">
                @if (canConfirmToPos()) {
                  <button
                    type="button"
                    (click)="confirmToPos()"
                    data-testid="simulator-confirm-pos-btn"
                    class="credi-btn-primary flex-1 min-h-[48px]"
                  >
                    Confirmar compra en {{ installments() }} cuotas
                  </button>
                }
                @if (returnTo() && returnTo() !== '/store/pos') {
                  <button
                    type="button"
                    (click)="navigateBack()"
                    data-testid="simulator-back-client-btn"
                    class="credi-btn-secondary flex-1 min-h-[48px]"
                  >
                    Volver a ficha del cliente
                  </button>
                }
              </div>
            } @else {
              <app-ui-state
                mode="empty"
                title="Ingresa los parámetros y calcula el cronograma"
                message="Define cliente, monto, número de cuotas y fecha para visualizar el método francés vencido."
                actionLabel="Calcular ahora"
                testIdPrefix="simulator-result"
                (action)="runSimulation()"
              />
            }
          </section>
        </div>
      }
    </app-shell-layout>
  `,
})
export class SimulatorPageComponent implements OnInit {
  private readonly clientsApi = inject(StoreClientsApiService);
  private readonly opsApi = inject(StoreOperationsApiService);
  private readonly authService = inject(AuthService);
  public readonly operationalClock = inject(OperationalClockService);
  private readonly connectivity = inject(OfflineConnectivityService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private dateTouchedByUser = false;

  /** Store clients available for simulation. */
  public readonly clients = signal<ClientSummary[]>([]);

  /** Initial load state for clients list. */
  public readonly clientsState = signal<'loading' | 'ready' | 'error'>('loading');

  /** Client list load error text. */
  public readonly clientsError = signal('');

  /** Selected client UUID or 'CUSTOM' for standalone parameter simulation. */
  public readonly selectedClientId = signal<string>('CUSTOM');

  /** Loaded full detail for selected client including cutoffTime and raw rate parameters. */
  public readonly selectedClientDetail = signal<ClientDetail | null>(null);

  /** Whether unsaved/custom override parameters from Screen 3 are active. */
  public readonly usingOverrideParams = signal(false);

  /** Return route passed via queryParams (e.g. '/store/pos' or '/store/clients/new'). */
  public readonly returnTo = signal<string | null>(null);

  /** Simulation principal amount. */
  public readonly amount = signal<number>(120);

  /** Number of monthly installments to simulate. */
  public readonly installments = signal<number>(3);

  /** Purchase timestamp string formatted for datetime-local input. */
  public readonly purchaseDateTime = signal<string>(
    this.operationalClock.nowLocalInputValue(),
  );

  /** Whether cycle grace days up to the cycle payment date should be capitalized. */
  public readonly applyGracePeriod = signal<boolean>(true);

  /** Custom or overridden currency code. */
  public readonly customCurrency = signal<CurrencyCode>('PEN');

  /** Custom or overridden credit limit for display. */
  public readonly customCreditLimit = signal<number>(500);

  /** Custom or overridden max installment horizon. */
  public readonly customMaxInstallments = signal<number>(6);

  /** Custom or overridden rate type. */
  public readonly customRateType = signal<RateType>('EFECTIVA');

  /** Custom or overridden rate period. */
  public readonly customRatePeriod = signal<RatePeriod>('ANUAL');

  /** Custom or overridden rate percentage value (e.g. 18.50). */
  public readonly customRatePercent = signal<number>(18.5);

  /** Custom or overridden nominal capitalization days. */
  public readonly customCapDays = signal<number | null>(null);

  /** Custom or overridden cutoff day (1..28). */
  public readonly customCutoffDay = signal<number>(25);

  /** Custom or overridden cutoff time ('HH:mm'). */
  public readonly customCutoffTime = signal<string>('23:59');

  /** Custom or overridden payment day (1..30). */
  public readonly customPaymentDay = signal<number>(5);

  /** Simulation execution state. */
  public readonly simState = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');

  /** Simulation execution error detail. */
  public readonly simError = signal('');

  /** Latest simulation output from backend API or offline 360/30 fallback engine. */
  public readonly simulation = signal<InstallmentSimulationResponse | null>(null);

  /** True when the displayed schedule was computed by the offline local 360/30 engine. */
  public readonly usedOfflineEngine = signal(false);

  /** Days 1..28 options for custom cutoff selector. */
  public readonly days1To28 = DAYS_1_TO_28;

  /** Days 1..30 options for custom payment day selector. */
  public readonly days1To30 = DAYS_1_TO_30;

  /** Selected client summary record when not in CUSTOM mode. */
  public readonly selectedClient = computed<ClientSummary | null>(() => {
    const id = this.selectedClientId();
    if (!id || id === 'CUSTOM') {
      return null;
    }
    return this.clients().find((c) => c.id === id) ?? null;
  });

  /** Active currency derived from client or custom parameters. */
  public readonly activeCurrency = computed<CurrencyCode>(() => {
    if (this.usingOverrideParams() || !this.selectedClient()) {
      return this.customCurrency();
    }
    return this.selectedClient()?.currency ?? 'PEN';
  });

  /** Active cutoff day for display and cycle hint. */
  public readonly activeCutoffDay = computed<number>(() => {
    if (this.usingOverrideParams() || !this.selectedClient()) {
      return this.customCutoffDay();
    }
    return this.selectedClient()?.cutoffDay ?? 25;
  });

  /** Active cutoff time ('HH:mm:ss') for cycle preview. */
  public readonly activeCutoffTime = computed<string>(() => {
    if (this.usingOverrideParams() || !this.selectedClient()) {
      return this.customCutoffTime();
    }
    return this.selectedClientDetail()?.creditCondition.cutoffTime ?? '23:59:00';
  });

  /** Active payment day for display and cycle hint. */
  public readonly activePaymentDay = computed<number>(() => {
    if (this.usingOverrideParams() || !this.selectedClient()) {
      return this.customPaymentDay();
    }
    return this.selectedClient()?.paymentDay ?? 5;
  });

  /** Active maximum installment limit. */
  public readonly activeMaxInstallments = computed<number>(() => {
    if (this.usingOverrideParams() || !this.selectedClient()) {
      return Math.max(1, this.customMaxInstallments());
    }
    return Math.max(1, this.selectedClient()?.maxInstallments ?? 3);
  });

  /** Available simulation installments, including a single French-method payment. */
  public readonly installmentOptions = computed(() => {
    const max = this.activeMaxInstallments();
    return Array.from({ length: max }, (_, index) => index + 1);
  });

  /** Effective annual compensatory rate for the active credit terms. */
  public readonly effectiveCompTeaLabel = computed(() => {
    const client = this.selectedClient();
    if (this.usingOverrideParams() || !client) {
      return computePreviewRates(
        this.customRateType(),
        this.customRatePeriod(),
        Number(this.customRatePercent()),
        this.customRateType() === 'NOMINAL' ? this.customCapDays() ?? 1 : null,
      ).displayRates.tea + ' %';
    }
    const detail = this.selectedClientDetail();
    if (detail?.id === client.id) {
      const cond = detail.creditCondition;
      return computePreviewRates(cond.compRateType, cond.compRatePeriod, toPercentRate(cond.compRateDecimal),
        cond.compCapDays).displayRates.tea + ' %';
    }
    return formatRatePercent(client.compAnnualEffectiveRateDecimal);
  });

  /** Live billing cycle preview for the selected purchase date and time. */
  public readonly cyclePreview = computed(() =>
    resolveCyclePreview(
      this.purchaseDateTime(),
      this.activeCutoffDay(),
      this.activeCutoffTime(),
      this.activePaymentDay(),
    ),
  );

  /** Whether simulated principal exceeds the selected client's available credit. */
  public readonly exceedsAvailable = computed(() => {
    const client = this.selectedClient();
    if (!client) {
      return false;
    }
    return Number(this.amount()) > client.availableCredit + 1e-9;
  });

  /** Non-grace installment schedule rows returned by the backend simulation. */
  public readonly installmentRows = computed<InstallmentScheduleItem[]>(() => {
    const sim = this.simulation();
    if (!sim) {
      return [];
    }
    return sim.schedule.filter((row) => !row.isGrace);
  });

  /** Grace period schedule row (period 0) when grace capitalization is active. */
  public readonly graceRow = computed<InstallmentScheduleItem | null>(() => {
    const sim = this.simulation();
    if (!sim) {
      return null;
    }
    return sim.schedule.find((row) => row.isGrace) ?? null;
  });

  constructor() {
    effect(() => {
      const version = this.operationalClock.syncVersion();
      if (version > 0 && !this.dateTouchedByUser) {
        this.purchaseDateTime.set(this.operationalClock.nowLocalInputValue());
        if (this.clientsState() === 'ready') {
          this.runSimulation();
        }
      }
    });
  }

  /** Whether the confirm-to-POS action should be displayed. */
  public readonly canConfirmToPos = computed(() => {
    const client = this.selectedClient();
    return client?.status === 'ACTIVO' && this.installments() >= 2 && !this.exceedsAvailable();
  });

  /**
   * Initializes store clients, reads incoming queryParams from Screen 3 or Screen 5, and runs initial simulation.
   */
  public ngOnInit(): void {
    this.loadClientsAndQuery();
  }

  /**
   * Loads store clients from GET /api/store/clients and binds incoming query parameters.
   */
  public loadClientsAndQuery(): void {
    this.clientsState.set('loading');
    this.clientsError.set('');

    this.clientsApi.listClients().subscribe({
      next: (items) => {
        this.clients.set(items);
        this.applyQueryParams(items);
        this.clientsState.set('ready');
        this.runSimulation();
      },
      error: (err: unknown) => {
        this.clientsError.set(
          extractErrorMessage(err, 'No se pudieron cargar los clientes para simular.'),
        );
        this.clientsState.set('error');
      },
    });
  }

  /**
   * Handles customer dropdown changes, clearing Screen 3 override flags when picking a saved client.
   *
   * @param clientId Selected client UUID or 'CUSTOM'.
   */
  public onClientSelected(clientId: string): void {
    this.selectedClientId.set(clientId);
    if (clientId === 'CUSTOM') {
      this.usingOverrideParams.set(true);
      this.selectedClientDetail.set(null);
      return;
    }

    this.usingOverrideParams.set(false);
    const client = this.clients().find((c) => c.id === clientId);
    if (client) {
      const max = Math.max(1, client.maxInstallments);
      if (this.installments() > max) {
        this.installments.set(max);
      }
      this.fetchClientDetail(client.id);
    }
    this.runSimulation();
  }

  /**
   * Resets Screen 3 unsaved overrides back to the saved conditions of the selected client.
   */
  public resetToSavedClientConditions(): void {
    this.usingOverrideParams.set(false);
    const id = this.selectedClientId();
    if (id && id !== 'CUSTOM') {
      this.fetchClientDetail(id);
    }
    this.runSimulation();
  }

  /**
   * Handles manual purchase timestamp edits and prevents automatic clock overwrites.
   *
   * @param value New datetime-local value.
   */
  public onPurchaseDateChange(value: string): void {
    this.dateTouchedByUser = true;
    this.purchaseDateTime.set(value);
  }

  /**
   * Toggles cycle grace capitalization and recalculates the simulation schedule immediately.
   *
   * @param enabled Whether grace period days apply.
   */
  public onGraceToggle(enabled: boolean): void {
    this.applyGracePeriod.set(Boolean(enabled));
    if (this.clientsState() === 'ready') {
      this.runSimulation();
    }
  }

  /**
   * Executes POST /api/store/simulations/installments using BigDecimal backend precision.
   */
  public runSimulation(): void {
    const amt = Number(this.amount());
    const count = Number(this.installments());
    if (!Number.isFinite(amt) || amt <= 0) {
      this.simError.set('Ingresa un monto mayor a 0.00 para calcular el cronograma.');
      this.simState.set('error');
      return;
    }

    const payload: InstallmentSimulationRequest = {
      amount: Number(amt.toFixed(2)),
      installments: Math.max(1, count),
      purchaseDateTime: this.normalizePurchaseDateTime(this.purchaseDateTime()),
      applyGracePeriod: this.applyGracePeriod(),
    };

    const clientId = this.selectedClientId();
    if (clientId && clientId !== 'CUSTOM' && !this.usingOverrideParams()) {
      payload.clientId = clientId;
    } else {
      if (clientId && clientId !== 'CUSTOM') {
        payload.clientId = clientId;
      }
      payload.overrideRate = {
        tipo: this.customRateType(),
        periodo: this.customRatePeriod(),
        tasa: toDecimalRate(Number(this.customRatePercent())),
        capitalizacionDias:
          this.customRateType() === 'NOMINAL' ? this.customCapDays() ?? 1 : null,
      };
      payload.cutoffDay = Number(this.customCutoffDay());
      payload.cutoffTime =
        this.customCutoffTime().length === 5
          ? `${this.customCutoffTime()}:00`
          : this.customCutoffTime();
      payload.paymentDay = Number(this.customPaymentDay());
    }

    this.simState.set('loading');
    this.simError.set('');

    if (!this.connectivity.refreshFromNavigator()) {
      this.simulation.set(this.computeOfflineFallback(payload));
      this.usedOfflineEngine.set(true);
      this.simState.set('ready');
      return;
    }

    this.opsApi.simulateInstallments(payload).subscribe({
      next: (res) => {
        this.connectivity.reportNetworkState(true);
        this.usedOfflineEngine.set(false);
        this.simulation.set(res);
        this.simState.set('ready');
      },
      error: (err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 0) {
          this.connectivity.reportNetworkState(false);
          this.simulation.set(this.computeOfflineFallback(payload));
          this.usedOfflineEngine.set(true);
          this.simState.set('ready');
          return;
        }
        this.usedOfflineEngine.set(false);
        this.simError.set(
          extractErrorMessage(err, 'No se pudo calcular el cronograma en el servidor.'),
        );
        this.simState.set('error');
      },
    });
  }

  private computeOfflineFallback(
    payload: InstallmentSimulationRequest,
  ): InstallmentSimulationResponse {
    const client = this.selectedClient();
    const detail = this.selectedClientDetail();
    const cond = detail && detail.id === client?.id ? detail.creditCondition : null;
    const useOverride = this.usingOverrideParams() || !client;

    return simulateOfflineFinancialPlan({
      amount: payload.amount,
      installments: payload.installments,
      currency: this.activeCurrency(),
      purchaseDateTime: payload.purchaseDateTime ?? this.operationalClock.nowLocalInputValue(),
      applyGracePeriod: payload.applyGracePeriod ?? this.applyGracePeriod(),
      cutoffDay: useOverride ? this.customCutoffDay() : (cond?.cutoffDay ?? client.cutoffDay),
      cutoffTime: useOverride ? this.customCutoffTime() : (cond?.cutoffTime ?? '23:59:00'),
      paymentDay: useOverride ? this.customPaymentDay() : (cond?.paymentDay ?? client.paymentDay),
      rateType: useOverride ? this.customRateType() : (cond?.compRateType ?? 'EFECTIVA'),
      ratePeriod: useOverride ? this.customRatePeriod() : (cond?.compRatePeriod ?? 'ANUAL'),
      rateDecimal: useOverride
        ? toDecimalRate(Number(this.customRatePercent()))
        : (cond?.compRateDecimal ?? client.compAnnualEffectiveRateDecimal),
      capDays: useOverride
        ? this.customRateType() === 'NOMINAL'
          ? (this.customCapDays() ?? 1)
          : null
        : (cond?.compCapDays ?? null),
    });
  }

  /**
   * Confirms the simulated plan and navigates back to Screen 5 POS with preselected installments.
   */
  public confirmToPos(): void {
    const client = this.selectedClient();
    if (!client || !this.canConfirmToPos()) {
      return;
    }
    void this.router.navigate(['/store/pos'], {
      queryParams: {
        clientId: client.id,
        modality: 'CUOTAS',
        installments: this.installments(),
        applyGracePeriod: this.applyGracePeriod(),
      },
    });
  }

  /**
   * Navigates back to the originating screen (POS, client form, or clients list).
   */
  public navigateBack(): void {
    const target = this.returnTo();
    if (target === '/store/pos') {
      void this.router.navigate(['/store/pos'], {
        queryParams: {
          clientId:
            this.selectedClientId() !== 'CUSTOM' ? this.selectedClientId() : undefined,
          installments: this.installments(),
        },
      });
      return;
    }
    if (target) {
      void this.router.navigateByUrl(target);
      return;
    }
    const clientId = this.selectedClientId();
    if (clientId && clientId !== 'CUSTOM' && this.usingOverrideParams()) {
      void this.router.navigate(['/store/clients', clientId, 'edit']);
      return;
    }
    if (this.usingOverrideParams()) {
      void this.router.navigate(['/store/clients/new']);
      return;
    }
    void this.router.navigate(['/store/pos']);
  }

  /**
   * Computes capitalized grace interest displayed in the warm cream grace row.
   *
   * @returns Grace interest monetary value.
   */
  public graceInterestAmount(): number {
    const sim = this.simulation();
    if (!sim) {
      return 0;
    }
    const graceRow = sim.schedule.find((row) => row.isGrace);
    if (graceRow) {
      return graceRow.interest;
    }
    return Math.max(0, Number((sim.capitalizedPrincipal - Number(this.amount())).toFixed(2)));
  }

  /**
   * Computes short DD/MM end date label for the grace period banner.
   *
   * @returns Short DD/MM date string.
   */
  public graceEndShortDate(): string {
    const sim = this.simulation();
    if (!sim) {
      return '-';
    }
    const graceRow = sim.schedule.find((row) => row.isGrace);
    if (graceRow) {
      return formatShortDateDDMM(graceRow.dueDate);
    }
    return formatShortDateDDMM(sim.firstPaymentDate);
  }

  /**
   * Returns currency symbol prefix for numeric inputs.
   *
   * @returns 'US$' or 'S/'.
   */
  public currencySymbol(): string {
    return this.activeCurrency() === 'USD' ? 'US$' : 'S/';
  }

  /**
   * Resolves the TCEA: backend value when present, otherwise dated cash-flow IRR (base 360).
   *
   * @param sim Active simulation response.
   * @returns TCEA as decimal fraction.
   */
  public tceaOf(sim: InstallmentSimulationResponse): number {
    if (typeof sim.tcea === 'number' && Number.isFinite(sim.tcea) && sim.tcea >= 0) {
      return sim.tcea;
    }
    return calculateCashFlowTcea(
      Number(this.amount()),
      this.purchaseDateTime().slice(0, 10),
      sim.schedule,
    );
  }

  /**
   * Formats a monetary amount using Credi currency formatting.
   *
   * @param value Monetary amount.
   * @param currency Currency code ('PEN' | 'USD').
   * @returns Formatted monetary string.
   */
  public formatMoney(value: number, currency: CurrencyCode = 'PEN'): string {
    return formatCurrency(value, currency);
  }

  /**
   * Formats a decimal interest rate as percentage text.
   *
   * @param decimalRate Decimal fraction rate.
   * @param decimals Decimal places.
   * @returns Formatted percentage string.
   */
  public formatRate(decimalRate: number, decimals: number): string {
    return formatRatePercent(decimalRate, decimals);
  }

  protected simRateLabel(result: InstallmentSimulationResponse, key: 'tem' | 'tcea'): string {
    const display = result.displayRates?.[key];
    return display !== undefined ? `${display} %` : this.formatRate(key === 'tem' ? result.tem : this.tceaOf(result), 7);
  }

  /** Shares the calculated TEM label with the formula panel. */
  public formatFormulaSummary(result: InstallmentSimulationResponse): string {
    return result.formulaSummary.replace(
      /\bTEM\s*=\s*[+-]?\d+(?:\.\d+)?\s*%/,
      `TEM = ${this.simRateLabel(result, 'tem')}`,
    );
  }

  /**
   * Formats ISO date strings into DD/MM/YYYY.
   *
   * @param isoDate ISO date string.
   * @returns Formatted date string.
   */
  public formatDate(isoDate: string): string {
    return formatDateDDMMYYYY(isoDate);
  }

  /**
   * Formats ISO date strings into short DD/MM.
   *
   * @param isoDate ISO date or datetime string.
   * @returns Short DD/MM string.
   */
  public formatShortDate(isoDate: string): string {
    return formatShortDateDDMM(isoDate);
  }

  /**
   * Zero-pads numeric day values to 2 digits.
   *
   * @param day Day integer 1..28.
   * @returns Two-digit string.
   */
  public padDay(day: number): string {
    return String(day).padStart(2, '0');
  }

  /**
   * Returns authenticated store commercial name.
   *
   * @returns Store commercial name.
   */
  public storeName(): string {
    return this.authService.user()?.storeName || 'Mi tienda';
  }

  private applyQueryParams(clients: ClientSummary[]): void {
    const qp = this.route.snapshot.queryParamMap;
    this.returnTo.set(qp.get('returnTo'));

    const qpClientId = qp.get('clientId');
    const qpAmount = Number(qp.get('amount'));
    const qpInstallments = Number(qp.get('installments'));
    const qpCurrency = qp.get('currency') as CurrencyCode | null;
    const qpLimit = Number(qp.get('creditLimit'));
    const qpMaxInst = Number(qp.get('maxInstallments'));
    const qpCutoffDay = Number(qp.get('cutoffDay'));
    const qpCutoffTime = qp.get('cutoffTime');
    const qpPaymentDay = Number(qp.get('paymentDay'));
    const qpRateType = qp.get('compRateType') as RateType | null;
    const qpRatePeriod = qp.get('compRatePeriod') as RatePeriod | null;
    const qpRateDecimal = qp.get('compRateDecimal');
    const qpRatePercent = qp.get('compRatePercent');
    const qpCapDays = Number(qp.get('compCapDays'));

    const hasCustomConditions =
      qpRateDecimal !== null ||
      qpRatePercent !== null ||
      Number.isFinite(qpCutoffDay) && qp.has('cutoffDay') ||
      Number.isFinite(qpPaymentDay) && qp.has('paymentDay');

    if (qpCurrency === 'PEN' || qpCurrency === 'USD') {
      this.customCurrency.set(qpCurrency);
    }
    if (Number.isFinite(qpLimit) && qpLimit > 0) {
      this.customCreditLimit.set(qpLimit);
    }
    if (Number.isFinite(qpMaxInst) && qpMaxInst >= 2) {
      this.customMaxInstallments.set(qpMaxInst);
    }
    if (Number.isFinite(qpCutoffDay) && qpCutoffDay >= 1 && qpCutoffDay <= 28) {
      this.customCutoffDay.set(qpCutoffDay);
    }
    if (qpCutoffTime) {
      this.customCutoffTime.set(qpCutoffTime);
    }
    if (Number.isFinite(qpPaymentDay) && qpPaymentDay >= 1 && qpPaymentDay <= 30) {
      this.customPaymentDay.set(qpPaymentDay);
    }
    if (qpRateType === 'EFECTIVA' || qpRateType === 'NOMINAL') {
      this.customRateType.set(qpRateType);
    }
    if (
      qpRatePeriod &&
      ['ANUAL', 'SEMESTRAL', 'TRIMESTRAL', 'MENSUAL', 'QUINCENAL', 'DIARIA'].includes(qpRatePeriod)
    ) {
      this.customRatePeriod.set(qpRatePeriod);
    }
    if (qpRateDecimal !== null && Number.isFinite(Number(qpRateDecimal))) {
      this.customRatePercent.set(toPercentRate(Number(qpRateDecimal)));
    } else if (qpRatePercent !== null && Number.isFinite(Number(qpRatePercent))) {
      this.customRatePercent.set(Number(qpRatePercent));
    }
    if (Number.isFinite(qpCapDays) && qpCapDays > 0) {
      this.customCapDays.set(qpCapDays);
    }

    if (qpClientId && clients.some((c) => c.id === qpClientId)) {
      this.selectedClientId.set(qpClientId);
      this.usingOverrideParams.set(hasCustomConditions);
      this.fetchClientDetail(qpClientId);
    } else if (hasCustomConditions || clients.length === 0) {
      this.selectedClientId.set('CUSTOM');
      this.usingOverrideParams.set(true);
    } else {
      const firstActive = clients.find((c) => c.status === 'ACTIVO') ?? clients[0];
      this.selectedClientId.set(firstActive.id);
      this.usingOverrideParams.set(false);
      this.fetchClientDetail(firstActive.id);
    }

    if (Number.isFinite(qpAmount) && qpAmount > 0) {
      this.amount.set(qpAmount);
    }
    const qpGrace = qp.get('applyGracePeriod');
    if (qpGrace === 'false') {
      this.applyGracePeriod.set(false);
    } else if (qpGrace === 'true') {
      this.applyGracePeriod.set(true);
    }

    const maxAllowed = this.activeMaxInstallments();
    if (Number.isInteger(qpInstallments) && qpInstallments >= 1) {
      this.installments.set(Math.min(maxAllowed, qpInstallments));
    } else {
      this.installments.set(Math.min(maxAllowed, 3));
    }
  }

  private fetchClientDetail(clientId: string): void {
    this.clientsApi.getClient(clientId).subscribe({
      next: (detail) => this.selectedClientDetail.set(detail),
      error: () => {
        /* Fallback to client summary fields if detail endpoint fails transiently. */
      },
    });
  }

  private normalizePurchaseDateTime(raw: string): string {
    const trimmed = (raw ?? '').trim();
    if (!trimmed) {
      return this.operationalClock.nowLocalInputValue();
    }
    return trimmed.length === 16 ? `${trimmed}:00` : trimmed;
  }
}
