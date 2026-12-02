import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, of, take } from 'rxjs';
import { ClientPortalApiService } from '../../core/api/client-portal-api.service';
import { AuthService } from '../../core/auth/auth.service';
import {
  AccountPurchaseItem,
  ClientAccountView,
  CreditCondition,
  CurrencyCode,
} from '../../core/models/domain.models';
import { OfflineConnectivityService } from '../../core/offline/offline-connectivity.service';
import {
  computePreviewRates,
  extractErrorMessage,
  formatCurrency,
  formatDateDDMMYYYY,
  formatRatePercent,
  toPercentRate,
} from '../../core/utils/format.util';
import { PdfExportService } from '../../core/utils/pdf-export.service';
import { FieldHelpComponent } from '../../shared/components/field-help/field-help.component';
import { OutlineIconComponent } from '../../shared/components/outline-icon/outline-icon.component';
import { ShellLayoutComponent } from '../../shared/components/shell-layout/shell-layout.component';
import { UiStateComponent } from '../../shared/components/ui-state/ui-state.component';
import { formatInstallmentPlanLabel, formatShortDateDDMM } from '../../shared/utils/ops-format.util';

/**
 * Screen 10 (Home): Client Portal Mi Cuenta matching Figure 10 and Table 30 contextual help.
 */
@Component({
  selector: 'app-client-account-page',
  standalone: true,
  imports: [
    RouterLink,
    OutlineIconComponent,
    ShellLayoutComponent,
    FieldHelpComponent,
    UiStateComponent,
  ],
  template: `
    <app-shell-layout pageTitle="Mi cuenta" [contextSubtitle]="storeContext()">
      @if (state() === 'loading') {
        <app-ui-state mode="loading" title="Cargando tu cuenta..." testIdPrefix="client-account" />
      } @else if (state() === 'error') {
        <app-ui-state
          mode="error"
          title="No se pudo cargar tu estado de cuenta"
          [message]="errorMessage()"
          testIdPrefix="client-account"
          (action)="loadAccount()"
        />
      } @else if (account(); as acc) {
        <!-- Greeting Header -->
        <div class="mb-5">
          <p class="text-xs font-medium text-emerald" data-testid="client-store-label">
            Tu cuenta en {{ acc.storeName }}
          </p>
          <h1 class="text-2xl font-extrabold text-ink tracking-tight" data-testid="client-greeting">
            Hola, {{ acc.clientFirstName }}
          </h1>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Left Column: Warm Cream Debes pagar hoy + Credito disponible -->
          <section class="lg:col-span-6 space-y-4">
            <!-- Warm Cream Hero Card (#FEFCE8) -->
            <div
              data-testid="client-due-today-card"
              class="rounded-[12px] border border-grace-border bg-grace-bg p-5 space-y-3"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-semibold text-slate">Debes pagar hoy</span>
                <app-field-help
                  title="Debes pagar hoy"
                  description="Total de tu lista al corte vigente, incluyendo intereses compensatorios y mora si ya venció la fecha de pago. Se cancela completo en la tienda."
                  fieldKey="client-due-today"
                />
              </div>

              <p
                data-testid="client-total-due"
                class="text-4xl font-extrabold text-ink tabular-nums tracking-tight"
              >
                {{ formatMoney(acc.totalDueToday, acc.currency) }}
              </p>

              <p class="text-xs font-medium tabular-nums" [class.text-grace-text]="acc.overdueDays > 0" [class.text-slate]="acc.overdueDays <= 0">
                @if (acc.totalDueToday <= 0) {
                  @if ((acc.upcomingCutoffsTotal ?? 0) > 0) {
                    {{ formatMoney(0, acc.currency) }} exigible hoy. Estás al día.
                  } @else {
                    Estás al día. No tienes listas de pago pendientes por el momento.
                  }
                } @else if (acc.overdueDays > 0 && acc.dueDate) {
                  Venció el {{ formatDate(acc.dueDate) }} · {{ acc.overdueDays }} días de atraso
                } @else if (acc.dueDate) {
                  Vence el {{ formatDate(acc.dueDate) }} · al día
                }
              </p>

              <div class="pt-2 border-t border-grace-border space-y-1.5 text-xs sm:text-sm tabular-nums">
                <div class="flex items-center justify-between">
                  <span class="text-slate">Interés por mora</span>
                  <span class="font-semibold text-ink">
                    {{ formatMoney(acc.imputationBreakdown.mora, acc.currency) }}
                  </span>
                </div>
                <div class="flex items-center justify-between">
                  <span class="text-slate">Interés compensatorio</span>
                  <span class="font-semibold text-ink">
                    {{ formatMoney(acc.imputationBreakdown.interesCompensatorio, acc.currency) }}
                  </span>
                </div>
                <div class="flex items-center justify-between">
                  <span class="text-slate">Capital</span>
                  <span class="font-semibold text-ink">
                    {{ formatMoney(acc.imputationBreakdown.capital, acc.currency) }}
                  </span>
                </div>
              </div>

              <p class="pt-2 border-t border-grace-border text-xs font-medium text-grace-text leading-relaxed">
                Se paga el total en la tienda; no se aceptan pagos parciales.
              </p>
            </div>

            @if (upcomingDisplayTotal(acc) > 0) {
              <div
                data-testid="client-upcoming-card"
                class="credi-card p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <p class="text-xs font-bold uppercase tracking-wider text-muted">Por vencer</p>
                  <p class="text-xs text-slate tabular-nums mt-0.5">
                    @if (upcomingDisplayDate(acc); as dueDate) {
                      Vence {{ formatDate(dueDate) }}
                    } @else {
                      Cuotas o listas aún no exigibles
                    }
                  </p>
                  @if (!acc.upcomingCutoffsTotal && acc.projectedUpcomingTotal) {
                    <p data-testid="client-upcoming-projected" class="text-[11px] text-muted mt-0.5">
                      Proyectado · {{ acc.projectedUpcomingItemCount ?? 0 }}
                      {{ acc.projectedUpcomingItemCount === 1 ? 'obligación' : 'obligaciones' }}
                    </p>
                  }
                </div>
                <p
                  data-testid="client-upcoming-total"
                  class="text-xl font-extrabold text-ink tabular-nums shrink-0"
                >
                  {{ formatMoney(upcomingDisplayTotal(acc), acc.currency) }}
                </p>
              </div>
            }

            <!-- Credito disponible Card -->
            <div class="credi-card p-5 space-y-2.5" data-testid="client-available-card">
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-semibold text-slate">Crédito disponible</span>
                <app-field-help
                  title="Crédito disponible"
                  description="Monto que aún puedes usar para nuevas compras al crédito dentro de tu línea aprobada."
                  fieldKey="client-available-credit"
                />
              </div>

              <p
                data-testid="client-available-credit"
                class="text-3xl font-extrabold text-ink tabular-nums"
              >
                {{ formatMoney(acc.availableCredit, acc.currency) }}
              </p>

              <div class="w-full h-2.5 rounded-full bg-gray-100 overflow-hidden">
                <div
                  class="h-full rounded-full bg-emerald transition-all"
                  [style.width.%]="availablePercent(acc.availableCredit, acc.creditLimit)"
                ></div>
              </div>

              <p class="text-xs text-muted tabular-nums">
                De una línea de {{ formatMoney(acc.creditLimit, acc.currency) }}
              </p>
            </div>
          </section>

          <!-- Right Column: Mis compras a credito + PDF + Mis condiciones -->
          <section class="lg:col-span-6 space-y-4">
            <!-- Mis compras a credito -->
            <div class="credi-card p-5 space-y-3" data-testid="client-purchases-summary">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-base font-extrabold text-ink">Mis compras a crédito</h2>
                <a
                  routerLink="/client/purchases"
                  data-testid="client-view-purchases-link"
                  class="min-h-[44px] inline-flex items-center px-2 text-xs font-bold text-emerald hover:underline"
                >
                  Ver todas
                </a>
              </div>

              @if (acc.purchases.length === 0) {
                <app-ui-state
                  mode="empty"
                  title="Aún no tienes compras a crédito"
                  message="Cuando compres en la tienda usando tu línea de crédito, aquí verás el detalle y tus cuotas."
                  testIdPrefix="client-account-purchases"
                />
              } @else {
                <div class="space-y-2.5">
                  @for (purchase of acc.purchases; track purchase.id) {
                    <div
                      [attr.data-testid]="'client-summary-purchase-' + purchase.ticketCode"
                      class="rounded-[10px] border border-border bg-white p-3.5 space-y-1"
                    >
                      <div class="flex items-start justify-between gap-2 text-sm font-bold text-ink tabular-nums">
                        <span class="truncate">
                          {{ formatShortDate(purchase.purchaseDate) }} · {{ purchase.summaryDescription }}
                        </span>
                        <span class="shrink-0">
                          {{ formatMoney(purchase.totalCredit, acc.currency) }}
                        </span>
                      </div>
                      <p class="text-xs text-slate tabular-nums">
                        {{ purchaseSummaryLine(purchase, acc.currency) }} ·
                        <span
                          [class.text-danger]="isPurchaseOverdue(purchase)"
                          [class.font-semibold]="isPurchaseOverdue(purchase)"
                        >
                          {{ purchase.statusLabel }}
                        </span>
                      </p>
                    </div>
                  }
                </div>

                @if ((acc.purchasesTotalPages ?? 1) > 1) {
                  <nav
                    aria-label="Paginación de mis compras"
                    data-testid="client-account-pagination"
                    class="flex items-center justify-between gap-3 pt-1"
                  >
                    <button
                      type="button"
                      (click)="goToPage(purchasesPage() - 1)"
                      [disabled]="purchasesPage() <= 0"
                      data-testid="client-account-prev-btn"
                      class="credi-btn-secondary min-h-[44px] px-4 text-xs"
                    >
                      Anterior
                    </button>
                    <span
                      data-testid="client-account-page-info"
                      class="text-xs font-semibold text-slate tabular-nums"
                    >
                      Página {{ purchasesPage() + 1 }} de {{ acc.purchasesTotalPages }}
                      ({{ acc.purchasesTotalElements ?? acc.purchases.length }})
                    </span>
                    <button
                      type="button"
                      (click)="goToPage(purchasesPage() + 1)"
                      [disabled]="purchasesPage() + 1 >= (acc.purchasesTotalPages ?? 1)"
                      data-testid="client-account-next-btn"
                      class="credi-btn-secondary min-h-[44px] px-4 text-xs"
                    >
                      Siguiente
                    </button>
                  </nav>
                }
              }

              <button
                type="button"
                (click)="downloadPdf(acc)"
                data-testid="client-download-pdf-btn"
                class="credi-btn-secondary w-full text-emerald border-emerald/35 hover:bg-emerald-soft"
              >
                <app-outline-icon name="pdf" [size]="17"></app-outline-icon>
                <span>Descargar mi estado de cuenta (PDF)</span>
              </button>
            </div>

            <!-- Mis condiciones -->
            <div class="credi-card p-5 space-y-3" data-testid="client-conditions-card">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-base font-extrabold text-ink">Mis condiciones</h2>
                <app-field-help
                  title="Mis condiciones"
                  description="Condiciones pactadas de tu línea de crédito bajo la Ley 27291. Las tasas cumplen los topes vigentes del BCRP."
                  fieldKey="client-conditions"
                />
              </div>

              <div class="grid grid-cols-2 gap-4 text-xs tabular-nums">
                <div>
                  <p class="text-muted">Tasa (TEA)</p>
                  <p class="text-base font-extrabold text-ink mt-0.5" data-testid="client-cond-tea">
                    {{ formatRate(compTea(acc.activeCondition), 2) }}
                  </p>
                </div>
                <div>
                  <p class="text-muted">Mora (TEA)</p>
                  <p class="text-base font-extrabold text-ink mt-0.5" data-testid="client-cond-mora">
                    {{ formatRate(moraTea(acc.activeCondition), 2) }}
                  </p>
                </div>
                <div>
                  <p class="text-muted">Corte</p>
                  <p class="text-base font-extrabold text-ink mt-0.5" data-testid="client-cond-cutoff">
                    Día {{ padDay(acc.activeCondition.cutoffDay) }} ·
                    {{ acc.activeCondition.cutoffTime.slice(0, 5) }}
                  </p>
                </div>
                <div>
                  <p class="text-muted">Pago</p>
                  <p class="text-base font-extrabold text-ink mt-0.5" data-testid="client-cond-payment">
                    Día {{ padDay(acc.activeCondition.paymentDay) }}
                  </p>
                </div>
                <div>
                  <p class="text-muted">Línea</p>
                  <p class="text-base font-extrabold text-ink mt-0.5" data-testid="client-cond-limit">
                    {{ formatMoney(acc.creditLimit, acc.currency) }}
                  </p>
                </div>
                <div>
                  <p class="text-muted">Plazo máximo</p>
                  <p class="text-base font-extrabold text-ink mt-0.5" data-testid="client-cond-term">
                    {{ acc.activeCondition.maxInstallments }}
                    {{ acc.activeCondition.maxInstallments === 1 ? 'mes' : 'meses' }}
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
      }
    </app-shell-layout>
  `,
})
export class ClientAccountPageComponent implements OnInit {
  private readonly clientApi = inject(ClientPortalApiService);
  private readonly authService = inject(AuthService);
  private readonly connectivity = inject(OfflineConnectivityService);
  private readonly pdfExport = inject(PdfExportService);

  /** Loaded client portal account snapshot. */
  public readonly account = signal<ClientAccountView | null>(null);

  /** Loading state. */
  public readonly state = signal<'loading' | 'ready' | 'error'>('loading');

  /** Load failure error detail. */
  public readonly errorMessage = signal('');

  /** Zero-based purchases page index. */
  public readonly purchasesPage = signal(0);

  /** Page size for purchases pagination. */
  public readonly purchasesSize = 20;

  /**
   * Fetches the authenticated client's account overview on initialization.
   */
  public ngOnInit(): void {
    this.loadAccount();
  }

  /**
   * Returns context subtitle for mobile/tablet shell header.
   *
   * @returns Store context string.
   */
  public storeContext(): string {
    const store = this.account()?.storeName || this.authService.user()?.storeName;
    return store ? `Tu cuenta en ${store}` : 'Credi · Cliente';
  }

  /**
   * Calls GET /api/client/me/account.
   *
   * @param page Zero-based purchases page index.
   */
  public loadAccount(page = this.purchasesPage()): void {
    this.purchasesPage.set(page);
    this.state.set('loading');
    this.errorMessage.set('');

    this.clientApi.getMyAccount(page, this.purchasesSize).subscribe({
      next: (data) => {
        this.account.set(data);
        if (data.purchasesPage !== undefined) {
          this.purchasesPage.set(data.purchasesPage);
        }
        this.state.set('ready');
        if (this.connectivity.isOnline()) {
          this.clientApi.getMyPurchases().pipe(take(1), catchError(() => of(null))).subscribe();
          this.clientApi.getMyPayments().pipe(take(1), catchError(() => of(null))).subscribe();
        }
      },
      error: (err: unknown) => {
        this.errorMessage.set(
          extractErrorMessage(err, 'No se pudo cargar tu cuenta de cliente.'),
        );
        this.state.set('error');
      },
    });
  }

  /**
   * Navigates to a specific purchases page on the client dashboard.
   *
   * @param page Zero-based page index.
   */
  public goToPage(page: number): void {
    const totalPages = this.account()?.purchasesTotalPages ?? 1;
    if (page < 0 || page >= totalPages) {
      return;
    }
    this.loadAccount(page);
  }

  /**
   * Downloads the client's personal account statement PDF via PdfExportService.
   *
   * @param acc Loaded ClientAccountView.
   */
  public downloadPdf(acc: ClientAccountView): void {
    this.pdfExport.exportClientAccountStatement(acc);
  }

  /**
   * Computes remaining available credit percentage clamped between 0 and 100.
   *
   * @param available Available credit balance.
   * @param limit Approved credit limit.
   * @returns Bar fill percentage.
   */
  public availablePercent(available: number, limit: number): number {
    if (limit <= 0) {
      return 0;
    }
    return Math.min(100, Math.max(0, (available / limit) * 100));
  }

  /**
   * Builds a concise purchase modality description matching Figure 10.
   *
   * @param purchase AccountPurchaseItem row.
   * @param currency Currency code ('PEN' | 'USD').
   * @returns Summary string.
   */
  public purchaseSummaryLine(purchase: AccountPurchaseItem, currency: CurrencyCode): string {
    if (purchase.modality === 'CUOTAS') {
      const nonGrace = (purchase.schedule ?? []).filter((row) => !row.isGrace);
      const lastInstallment = nonGrace.length > 0 ? nonGrace[nonGrace.length - 1].payment : null;
      const base = formatInstallmentPlanLabel(
        purchase.installments,
        purchase.constantInstallment ?? 0,
        lastInstallment,
        currency,
      );
      if (purchase.nextDueDate && !this.isPurchaseOverdue(purchase)) {
        return `${base} · primera el ${this.formatDate(purchase.nextDueDate)}`;
      }
      return base;
    }
    const totalWithInt = purchase.singlePaymentTotalWithInterest ?? purchase.totalCredit;
    return `Pago único · ${this.formatMoney(totalWithInt, currency)} con interés al ${this.formatShortDate(purchase.singlePaymentDueDate)}`;
  }

  /**
   * Checks whether a purchase has an overdue installment or pending late status.
   *
   * @param purchase AccountPurchaseItem row.
   * @returns True if overdue.
   */
  public isPurchaseOverdue(purchase: AccountPurchaseItem): boolean {
    const label = (purchase.statusLabel ?? '').toLowerCase();
    return label.includes('vencid') || label.includes('atraso') || purchase.overdueInstallmentNumber !== null;
  }

  /**
   * Resolves compensatory annual effective rate from active CreditCondition.
   *
   * @param cond Active CreditCondition.
   * @returns Decimal TEA value.
   */
  public compTea(cond: CreditCondition): number {
    if (cond.compAnnualEffectiveRateDecimal !== undefined && cond.compAnnualEffectiveRateDecimal !== null) {
      return cond.compAnnualEffectiveRateDecimal;
    }
    return computePreviewRates(
      cond.compRateType,
      cond.compRatePeriod,
      toPercentRate(cond.compRateDecimal),
      cond.compCapDays,
    ).tea;
  }

  /**
   * Resolves moratory annual effective rate from active CreditCondition.
   *
   * @param cond Active CreditCondition.
   * @returns Decimal mora TEA value.
   */
  public moraTea(cond: CreditCondition): number {
    if (cond.moraAnnualEffectiveRateDecimal !== undefined && cond.moraAnnualEffectiveRateDecimal !== null) {
      return cond.moraAnnualEffectiveRateDecimal;
    }
    return computePreviewRates(
      cond.moraRateType,
      cond.moraRatePeriod,
      toPercentRate(cond.moraRateDecimal),
      cond.moraCapDays,
    ).tea;
  }

  /**
   * Formats monetary amounts using Credi currency formatting.
   *
   * @param amount Monetary amount.
   * @param currency Currency code ('PEN' | 'USD').
   * @returns Formatted currency string.
   */
  public formatMoney(amount: number, currency: CurrencyCode = 'PEN'): string {
    return formatCurrency(amount, currency);
  }

  /**
   * Formats decimal interest rates as percentage strings.
   *
   * @param decimalRate Decimal fraction rate.
   * @param decimals Precision digits.
   * @returns Percentage text.
   */
  public formatRate(decimalRate: number, decimals: number): string {
    return formatRatePercent(decimalRate, decimals);
  }

  /** Upcoming total: billed cutoffs first, falling back to the projected (unbilled) amount. */
  public upcomingDisplayTotal(acc: ClientAccountView): number {
    return acc.upcomingCutoffsTotal || acc.projectedUpcomingTotal || 0;
  }

  /** Upcoming due date matching {@link upcomingDisplayTotal}. */
  public upcomingDisplayDate(acc: ClientAccountView): string | null {
    return acc.nextUpcomingDueDate || acc.projectedUpcomingDueDate || null;
  }

  /**
   * Formats ISO dates into DD/MM/YYYY.
   *
   * @param isoValue ISO date string.
   * @returns Peruvian date string.
   */
  public formatDate(isoValue: string | null | undefined): string {
    return formatDateDDMMYYYY(isoValue);
  }

  /**
   * Formats ISO dates into short DD/MM.
   *
   * @param isoValue ISO date string.
   * @returns Short DD/MM string.
   */
  public formatShortDate(isoValue: string | null | undefined): string {
    return formatShortDateDDMM(isoValue);
  }

  /**
   * Zero-pads day numbers to two digits.
   *
   * @param day Day integer 1..28.
   * @returns Two-digit string.
   */
  public padDay(day: number): string {
    return String(day).padStart(2, '0');
  }
}
