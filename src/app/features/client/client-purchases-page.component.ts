import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { catchError, forkJoin, of } from 'rxjs';
import { ClientPortalApiService } from '../../core/api/client-portal-api.service';
import { AuthService } from '../../core/auth/auth.service';
import {
  ClientPurchaseItem,
  CurrencyCode,
  PaymentModality,
} from '../../core/models/domain.models';
import { OfflineConnectivityService } from '../../core/offline/offline-connectivity.service';
import {
  extractErrorMessage,
  formatCurrency,
  formatDateDDMMYYYY,
} from '../../core/utils/format.util';
import { FieldHelpComponent } from '../../shared/components/field-help/field-help.component';
import { OutlineIconComponent } from '../../shared/components/outline-icon/outline-icon.component';
import { ShellLayoutComponent } from '../../shared/components/shell-layout/shell-layout.component';
import { UiStateComponent } from '../../shared/components/ui-state/ui-state.component';
import { formatInstallmentPlanLabel, formatShortDateDDMM } from '../../shared/utils/ops-format.util';

/**
 * Screen 10 (Purchases View): Client Portal chronological credit purchases and expandable installment schedules.
 */
@Component({
  selector: 'app-client-purchases-page',
  standalone: true,
  imports: [OutlineIconComponent, ShellLayoutComponent, FieldHelpComponent, UiStateComponent],
  template: `
    <app-shell-layout pageTitle="Mis compras" [contextSubtitle]="storeContext()">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div>
          <p class="text-xs font-medium text-emerald">{{ storeContext() }}</p>
          <h1 class="text-2xl font-extrabold text-ink tracking-tight">Mis compras a crédito</h1>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-xs font-medium text-slate">Cronogramas método francés</span>
          <app-field-help
            title="Mis compras a crédito"
            description="Muestra tus consumos al crédito ordenados por fecha. En compras en cuotas puedes desplegar el cronograma completo de capital, interés y saldo."
            fieldKey="client-purchases-info"
          />
        </div>
      </div>

      <!-- Modality Filter Chips -->
      <div class="flex flex-wrap items-center gap-2 mb-5" role="tablist" aria-label="Filtrar compras por modalidad">
        @for (chip of filters; track chip.value) {
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="modalityFilter() === chip.value"
            (click)="modalityFilter.set(chip.value)"
            [attr.data-testid]="'client-purchases-filter-' + chip.value"
            class="min-h-[44px] px-4 rounded-full text-xs font-semibold border transition-colors"
            [class.bg-emerald]="modalityFilter() === chip.value"
            [class.text-white]="modalityFilter() === chip.value"
            [class.border-emerald]="modalityFilter() === chip.value"
            [class.bg-white]="modalityFilter() !== chip.value"
            [class.text-slate]="modalityFilter() !== chip.value"
            [class.border-border]="modalityFilter() !== chip.value"
          >
            {{ chip.label }}
          </button>
        }
      </div>

      @if (state() === 'loading') {
        <app-ui-state mode="loading" title="Cargando historial de compras..." testIdPrefix="client-purchases" />
      } @else if (state() === 'error') {
        <div [attr.data-testid]="offlineEmptyCache() ? 'client-purchases-offline-empty-cache' : null">
          <app-ui-state
            mode="error"
            [title]="offlineEmptyCache() ? 'Historial de compras aún no guardado sin conexión' : 'No se pudieron consultar tus compras'"
            [message]="errorMessage()"
            actionLabel="Reintentar"
            testIdPrefix="client-purchases"
            (action)="loadPurchases()"
          />
        </div>
      } @else if (filteredPurchases().length === 0) {
        <app-ui-state
          mode="empty"
          title="Sin compras en esta vista"
          [message]="
            modalityFilter() !== 'TODAS'
              ? 'No tienes compras registradas bajo esta modalidad.'
              : 'Cuando registres compras a crédito en la tienda aparecerán aquí con su detalle.'
          "
          [actionLabel]="modalityFilter() !== 'TODAS' ? 'Ver todas' : ''"
          testIdPrefix="client-purchases"
          (action)="modalityFilter.set('TODAS')"
        />
      } @else {
        <div class="space-y-3" data-testid="client-purchases-list">
          @for (purchase of filteredPurchases(); track purchase.id) {
            <article
              [attr.data-testid]="'client-purchase-card-' + purchase.ticketCode"
              class="credi-card p-4 sm:p-5 space-y-3"
            >
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="min-w-0 space-y-0.5">
                  <p class="text-xs font-semibold text-muted tabular-nums">
                    {{ formatDate(purchase.purchaseDate) }} · {{ purchase.ticketCode }}
                  </p>
                  <h2 class="text-base font-extrabold text-ink">
                    {{ purchase.summaryDescription }}
                  </h2>
                  <p class="text-xs text-slate tabular-nums">
                    {{ modalitySummary(purchase) }}
                  </p>
                </div>

                <div class="text-right shrink-0">
                  <p class="text-lg font-extrabold text-ink tabular-nums">
                    {{ formatMoney(purchase.totalCredit) }}
                  </p>
                  <span
                    class="inline-block mt-1 px-2.5 py-0.5 rounded-[6px] text-[11px] font-semibold"
                    [class.bg-danger-bg]="isOverdue(purchase)"
                    [class.text-danger]="isOverdue(purchase)"
                    [class.bg-emerald-soft]="!isOverdue(purchase) && isSettled(purchase)"
                    [class.text-emerald]="!isOverdue(purchase) && isSettled(purchase)"
                    [class.bg-gray-100]="!isOverdue(purchase) && !isSettled(purchase)"
                    [class.text-slate]="!isOverdue(purchase) && !isSettled(purchase)"
                  >
                    {{ purchase.statusLabel }}
                  </span>
                </div>
              </div>

              @if (purchase.schedule.length > 0) {
                <div class="pt-2 border-t border-border">
                  <button
                    type="button"
                    (click)="toggleSchedule(purchase.id)"
                    [attr.aria-expanded]="isExpanded(purchase.id)"
                    [attr.data-testid]="'client-purchase-expand-' + purchase.ticketCode"
                    class="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold text-emerald hover:underline"
                  >
                    <span>
                      {{ isExpanded(purchase.id) ? 'Ocultar cronograma de cuotas' : 'Ver cronograma de cuotas' }}
                    </span>
                    <app-outline-icon
                      [name]="isExpanded(purchase.id) ? 'caret-up' : 'caret-down'"
                      [size]="16"
                    ></app-outline-icon>
                  </button>

                  @if (isExpanded(purchase.id)) {
                    <div
                      class="mt-2.5 space-y-2"
                      [attr.data-testid]="'client-purchase-schedule-' + purchase.ticketCode"
                    >
                      @for (row of purchase.schedule; track row.period) {
                        <div
                          class="rounded-[10px] border p-3 flex items-center justify-between gap-3 text-xs tabular-nums"
                          [class.bg-grace-bg]="row.isGrace"
                          [class.border-grace-border]="row.isGrace"
                          [class.bg-paper]="!row.isGrace"
                          [class.border-border]="!row.isGrace"
                        >
                          <div>
                            <p class="font-bold text-ink">
                              {{ row.isGrace ? 'Periodo de gracia' : 'Cuota ' + row.period }} ·
                              {{ formatDate(row.dueDate) }}
                            </p>
                            <p class="text-slate mt-0.5">
                              Capital {{ row.amortization.toFixed(2) }} · Interés {{ row.interest.toFixed(2) }}
                              @if (row.status) {
                                · <span class="font-semibold">{{ row.status }}</span>
                              }
                            </p>
                          </div>
                          <div class="text-right shrink-0">
                            <p class="text-sm font-extrabold text-ink">
                              {{ row.isGrace ? 'Sin pago' : formatMoney(row.payment) }}
                            </p>
                            <p class="text-[11px] text-muted">Saldo {{ row.balance.toFixed(2) }}</p>
                          </div>
                        </div>
                      }
                    </div>
                  }
                </div>
              }
            </article>
          }
        </div>
      }
    </app-shell-layout>
  `,
})
export class ClientPurchasesPageComponent implements OnInit {
  private readonly clientApi = inject(ClientPortalApiService);
  private readonly authService = inject(AuthService);
  private readonly connectivity = inject(OfflineConnectivityService);

  /** Loaded chronological purchases list. */
  public readonly purchases = signal<ClientPurchaseItem[]>([]);

  /** Store commercial name resolved from account/session. */
  public readonly storeName = signal<string>('');

  /** Active currency code resolved from account payload. */
  public readonly currency = signal<CurrencyCode>('PEN');

  /** Active modality filter chip. */
  public readonly modalityFilter = signal<'TODAS' | PaymentModality>('TODAS');

  /** Set of purchase IDs with expanded schedules. */
  public readonly expandedIds = signal<Set<string>>(new Set());

  /** Page load state. */
  public readonly state = signal<'loading' | 'ready' | 'error'>('loading');

  /** Load failure error detail. */
  public readonly errorMessage = signal('');

  /** Flag indicating offline empty-cache failure (status === 0 while offline). */
  public readonly offlineEmptyCache = signal(false);

  /** Filter chips configuration. */
  public readonly filters: { label: string; value: 'TODAS' | PaymentModality }[] = [
    { label: 'Todas', value: 'TODAS' },
    { label: 'En cuotas', value: 'CUOTAS' },
    { label: 'Pago único', value: 'PAGO_UNICO' },
  ];

  /** Purchases filtered by selected modality chip. */
  public readonly filteredPurchases = computed(() => {
    const mod = this.modalityFilter();
    if (mod === 'TODAS') {
      return this.purchases();
    }
    return this.purchases().filter((p) => p.modality === mod);
  });

  /**
   * Loads client purchases and store currency metadata on initialization.
   */
  public ngOnInit(): void {
    this.loadPurchases();
  }

  /**
   * Returns context subtitle for mobile/tablet headers.
   *
   * @returns Store context string.
   */
  public storeContext(): string {
    const store = this.storeName() || this.authService.user()?.storeName;
    return store ? `Tu cuenta en ${store}` : 'Credi · Cliente';
  }

  /**
   * Fetches GET /api/client/me/purchases along with account metadata.
   */
  public loadPurchases(): void {
    this.state.set('loading');
    this.errorMessage.set('');
    this.offlineEmptyCache.set(false);

    forkJoin({
      purchases: this.clientApi.getMyPurchases(),
      account: this.clientApi.getMyAccount().pipe(catchError(() => of(null))),
    }).subscribe({
      next: ({ purchases, account }) => {
        this.purchases.set(purchases);
        if (account) {
          this.currency.set(account.currency);
          this.storeName.set(account.storeName);
        }
        this.state.set('ready');
      },
      error: (err: unknown) => {
        const isOfflineError =
          err instanceof HttpErrorResponse && err.status === 0 && this.connectivity.isOffline();
        this.offlineEmptyCache.set(isOfflineError);
        this.errorMessage.set(
          isOfflineError
            ? 'No pudimos cargar tu historial de compras porque esta vista aun no se guardo en este dispositivo sin internet. Conéctate para sincronizarla; no perderas tu sesion.'
            : extractErrorMessage(err, 'No se pudo obtener tu historial de compras.'),
        );
        this.state.set('error');
      },
    });
  }

  /**
   * Toggles expansion state for a purchase's installment schedule.
   *
   * @param purchaseId Purchase UUID.
   */
  public toggleSchedule(purchaseId: string): void {
    this.expandedIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(purchaseId)) {
        next.delete(purchaseId);
      } else {
        next.add(purchaseId);
      }
      return next;
    });
  }

  /**
   * Checks whether a purchase schedule drawer is currently open.
   *
   * @param purchaseId Purchase UUID.
   * @returns True when expanded.
   */
  public isExpanded(purchaseId: string): boolean {
    return this.expandedIds().has(purchaseId);
  }

  /**
   * Formats modality details for a purchase card.
   *
   * @param purchase ClientPurchaseItem row.
   * @returns Spanish modality description.
   */
  public modalitySummary(purchase: ClientPurchaseItem): string {
    if (purchase.modality === 'CUOTAS') {
      const nonGrace = (purchase.schedule ?? []).filter((row) => !row.isGrace);
      const lastInstallment = nonGrace.length > 0 ? nonGrace[nonGrace.length - 1].payment : null;
      return formatInstallmentPlanLabel(
        purchase.installments,
        purchase.constantInstallment ?? 0,
        lastInstallment,
        this.currency(),
      );
    }
    const totalWithInt = purchase.singlePaymentTotalWithInterest ?? purchase.totalCredit;
    return `Pago único · ${this.formatMoney(totalWithInt)} con interés al ${formatShortDateDDMM(purchase.singlePaymentDueDate)}`;
  }

  /**
   * Checks if purchase status indicates overdue installments.
   *
   * @param purchase ClientPurchaseItem row.
   * @returns True when overdue.
   */
  public isOverdue(purchase: ClientPurchaseItem): boolean {
    const label = (purchase.statusLabel ?? '').toLowerCase();
    return label.includes('vencid') || label.includes('atraso') || purchase.overdueInstallmentNumber !== null;
  }

  /**
   * Checks if purchase is already settled.
   *
   * @param purchase ClientPurchaseItem row.
   * @returns True when cancelled/paid.
   */
  public isSettled(purchase: ClientPurchaseItem): boolean {
    const label = (purchase.statusLabel ?? '').toLowerCase();
    return label.includes('pagad') || label.includes('cancelad');
  }

  /**
   * Formats currency amount using the client's contracted currency.
   *
   * @param amount Monetary amount.
   * @returns Formatted currency string.
   */
  public formatMoney(amount: number): string {
    return formatCurrency(amount, this.currency());
  }

  /**
   * Formats ISO date strings into DD/MM/YYYY.
   *
   * @param isoValue ISO date string.
   * @returns Peruvian date string.
   */
  public formatDate(isoValue: string): string {
    return formatDateDDMMYYYY(isoValue);
  }
}
