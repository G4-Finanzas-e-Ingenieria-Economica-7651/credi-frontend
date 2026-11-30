import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, effect, inject, OnInit, signal, viewChild } from '@angular/core';
import { ClientPortalApiService } from '../../core/api/client-portal-api.service';
import { AuthService } from '../../core/auth/auth.service';
import {
  ClientPaymentRecord,
  CurrencyCode,
  PaymentMethod,
} from '../../core/models/domain.models';
import { OfflineConnectivityService } from '../../core/offline/offline-connectivity.service';
import {
  extractErrorMessage,
  formatCurrency,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
} from '../../core/utils/format.util';
import { FieldHelpComponent } from '../../shared/components/field-help/field-help.component';
import { OutlineIconComponent } from '../../shared/components/outline-icon/outline-icon.component';
import { ShellLayoutComponent } from '../../shared/components/shell-layout/shell-layout.component';
import { UiStateComponent } from '../../shared/components/ui-state/ui-state.component';
import {
  finishDialogOutsidePointer,
  startDialogOutsidePointer,
  syncNativeDialogOpen,
} from '../../shared/utils/dialog.util';
import { formatPaymentMethodLabel } from '../../shared/utils/ops-format.util';

/**
 * Screen 10 (Payments View): Client Portal payment history, Art. 1257 breakdown, and printable receipts.
 */
@Component({
  selector: 'app-client-payments-page',
  standalone: true,
  imports: [OutlineIconComponent, ShellLayoutComponent, FieldHelpComponent, UiStateComponent],
  template: `
    <app-shell-layout pageTitle="Mis pagos" [contextSubtitle]="storeContext()">
      <div class="print:hidden">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <div>
            <p class="text-xs font-medium text-emerald">{{ storeContext() }}</p>
            <h1 class="text-2xl font-extrabold text-ink tracking-tight">Historial de pagos</h1>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-xs font-medium text-slate">Imputación legal Art. 1257 C.C.</span>
            <app-field-help
              title="Historial de pagos"
              description="Cada pago cancela una lista al corte por el monto total (Art. 1221 C.C.) y se aplica primero a mora, luego a interés compensatorio y finalmente a capital (Art. 1257 C.C.)."
              fieldKey="client-payments-info"
            />
          </div>
        </div>

        <div class="mb-5 rounded-[12px] border border-emerald-ring bg-emerald-soft/60 p-4 text-xs text-ink leading-relaxed">
          Cada pago cancela el total de tu lista al corte (Art. 1221 C.C.) e imputa en orden legal:
          <strong class="text-emerald">1. Mora · 2. Interés compensatorio · 3. Capital</strong>
          (Art. 1257 C.C.).
        </div>

        @if (state() === 'loading') {
          <app-ui-state mode="loading" title="Cargando tus pagos..." testIdPrefix="client-payments" />
        } @else if (state() === 'error') {
          <div [attr.data-testid]="offlineEmptyCache() ? 'client-payments-offline-empty-cache' : null">
            <app-ui-state
              mode="error"
              [title]="offlineEmptyCache() ? 'Historial de pagos aún no guardado sin conexión' : 'No se pudo consultar tu historial de pagos'"
              [message]="errorMessage()"
              actionLabel="Reintentar"
              testIdPrefix="client-payments"
              (action)="loadPayments()"
            />
          </div>
        } @else if (payments().length === 0) {
          <app-ui-state
            mode="empty"
            title="Aún no registras pagos"
            message="Cuando canceles una lista al corte en tu tienda, tu comprobante y su desglose aparecerán aquí."
            testIdPrefix="client-payments"
          />
        } @else {
          <div class="space-y-3" data-testid="client-payments-list">
            @for (pay of payments(); track pay.paymentId) {
              <article
                [attr.data-testid]="'client-payment-card-' + pay.paymentId"
                class="credi-card p-4 sm:p-5 space-y-3"
              >
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="space-y-0.5">
                    <p class="text-xs font-semibold text-muted tabular-nums">
                      <span
                        class="font-bold text-emerald"
                        [attr.data-testid]="'client-payment-code-' + pay.paymentId"
                      >
                        {{ pay.receiptCode || pay.paymentId }}
                      </span>
                      · Pagado el {{ formatDateTime(pay.paymentDateTime) }}
                    </p>
                    <h2 class="text-base font-extrabold text-ink tabular-nums">
                      Lista del corte {{ formatDate(pay.cutoffDate) }}
                    </h2>
                    <p class="text-xs text-slate tabular-nums">
                      Medio: <strong>{{ methodLabel(pay.paymentMethod) }}</strong>
                      @if (pay.operationNumber) {
                        · N.º op. {{ pay.operationNumber }}
                      }
                    </p>
                  </div>

                  <div class="text-right shrink-0">
                    <p class="text-lg font-extrabold text-emerald tabular-nums">
                      {{ formatMoney(pay.totalAmount, pay.currency) }}
                    </p>
                    <span class="inline-block mt-1 px-2.5 py-0.5 rounded-[6px] bg-emerald-soft text-emerald text-[11px] font-semibold">
                      Pago total
                    </span>
                  </div>
                </div>

                <!-- Imputation Breakdown -->
                <div class="grid grid-cols-3 gap-2 pt-2 border-t border-border text-xs tabular-nums">
                  <div class="rounded-[8px] bg-paper px-3 py-2">
                    <p class="text-[11px] text-muted">1. Mora</p>
                    <p class="font-bold text-ink mt-0.5">
                      {{ formatMoney(pay.mora, pay.currency) }}
                    </p>
                  </div>
                  <div class="rounded-[8px] bg-paper px-3 py-2">
                    <p class="text-[11px] text-muted">2. Interés comp.</p>
                    <p class="font-bold text-ink mt-0.5">
                      {{ formatMoney(pay.interesCompensatorio, pay.currency) }}
                    </p>
                  </div>
                  <div class="rounded-[8px] bg-paper px-3 py-2">
                    <p class="text-[11px] text-muted">3. Capital</p>
                    <p class="font-bold text-ink mt-0.5">
                      {{ formatMoney(pay.capital, pay.currency) }}
                    </p>
                  </div>
                </div>

                <div class="flex justify-end">
                  <button
                    type="button"
                    (click)="openReceipt(pay)"
                    [attr.data-testid]="'client-payment-receipt-btn-' + pay.paymentId"
                    class="credi-btn-secondary text-xs"
                  >
                    <app-outline-icon name="document" [size]="15"></app-outline-icon>
                    <span>Ver comprobante</span>
                  </button>
                </div>
              </article>
            }
          </div>
        }
      </div>

      <!-- Printable Receipt Native Dialog -->
      <dialog
        #receiptDialog
        [attr.closedby]="'any'"
        aria-labelledby="client-receipt-title"
        data-testid="client-payment-receipt-modal"
        (close)="onReceiptNativeClose()"
        (pointerdown)="onReceiptPointerDown($event)"
        (pointerup)="onReceiptPointerUp($event)"
        class="credi-dialog"
      >
        @if (selectedReceipt(); as rec) {
          <div class="p-5 space-y-4 overflow-y-auto print:p-0">
            <div class="flex items-start justify-between gap-2 pb-3 border-b border-border">
              <div>
                <p class="text-xs font-bold uppercase tracking-wider text-emerald">
                  Comprobante de pago
                </p>
                <h2 id="client-receipt-title" class="text-lg font-extrabold text-ink mt-0.5">
                  {{ storeContext() }}
                </h2>
                <p
                  class="text-xs font-semibold text-muted tabular-nums"
                  data-testid="client-payment-receipt-code"
                >
                  Ref. {{ rec.receiptCode || rec.paymentId }}
                </p>
              </div>
              <button
                type="button"
                (click)="selectedReceipt.set(null)"
                aria-label="Cerrar comprobante"
                data-testid="client-payment-close-btn"
                class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] text-slate hover:bg-gray-100 print:hidden"
              >
                <app-outline-icon name="close" [size]="18"></app-outline-icon>
              </button>
            </div>

            <div class="space-y-2 text-xs sm:text-sm tabular-nums">
              <div class="flex justify-between">
                <span class="text-slate">Titular</span>
                <span class="font-bold text-ink">{{ clientFullName() }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate">Fecha y hora</span>
                <span class="font-semibold text-ink">{{ formatDateTime(rec.paymentDateTime) }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate">Lista al corte</span>
                <span class="font-semibold text-ink">{{ formatDate(rec.cutoffDate) }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate">Medio de pago</span>
                <span class="font-semibold text-ink">{{ methodLabel(rec.paymentMethod) }}</span>
              </div>
              @if (rec.operationNumber) {
                <div class="flex justify-between">
                  <span class="text-slate">N.o operacion</span>
                  <span class="font-semibold text-ink">{{ rec.operationNumber }}</span>
                </div>
              }
            </div>

            <div class="rounded-[10px] border border-border bg-paper p-3.5 space-y-1.5 text-xs sm:text-sm tabular-nums">
              <p class="text-[11px] font-bold uppercase tracking-wider text-muted">
                Desglose Art. 1257 C.C.
              </p>
              <div class="flex justify-between">
                <span class="text-slate">1. Interes moratorio</span>
                <span class="font-semibold text-ink">{{ formatMoney(rec.mora, rec.currency) }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate">2. Interes compensatorio</span>
                <span class="font-semibold text-ink">
                  {{ formatMoney(rec.interesCompensatorio, rec.currency) }}
                </span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate">3. Capital</span>
                <span class="font-semibold text-ink">{{ formatMoney(rec.capital, rec.currency) }}</span>
              </div>
              <div class="pt-2 border-t border-border flex justify-between text-base font-extrabold text-emerald">
                <span>Total pagado</span>
                <span>{{ formatMoney(rec.totalAmount, rec.currency) }}</span>
              </div>
            </div>

            <div class="flex gap-2.5 pt-1 print:hidden">
              <button
                type="button"
                (click)="printReceipt()"
                data-testid="client-payment-print-btn"
                class="credi-btn-primary flex-1"
              >
                <app-outline-icon name="print" [size]="16"></app-outline-icon>
                <span>Imprimir</span>
              </button>
              <button
                type="button"
                (click)="selectedReceipt.set(null)"
                data-testid="client-payment-footer-close-btn"
                class="credi-btn-secondary"
              >
                Cerrar
              </button>
            </div>
          </div>
        }
      </dialog>
    </app-shell-layout>
  `,
})
export class ClientPaymentsPageComponent implements OnInit {
  private readonly clientApi = inject(ClientPortalApiService);
  private readonly authService = inject(AuthService);
  private readonly connectivity = inject(OfflineConnectivityService);

  /** Loaded client payment history records. */
  public readonly payments = signal<ClientPaymentRecord[]>([]);

  /** Currently inspected payment receipt for modal/print view. */
  public readonly selectedReceipt = signal<ClientPaymentRecord | null>(null);

  /** Loading state. */
  public readonly state = signal<'loading' | 'ready' | 'error'>('loading');

  /** Load failure error detail. */
  public readonly errorMessage = signal('');

  /** Flag indicating offline empty-cache failure (status === 0 while offline). */
  public readonly offlineEmptyCache = signal(false);

  private readonly receiptDialogRef = viewChild<ElementRef<HTMLDialogElement>>('receiptDialog');
  private receiptStartedOutside = false;

  constructor() {
    effect(() => {
      syncNativeDialogOpen(this.receiptDialogRef()?.nativeElement, Boolean(this.selectedReceipt()));
    });
  }

  /**
   * Loads client payment receipts on component initialization.
   */
  public ngOnInit(): void {
    this.loadPayments();
  }

  public onReceiptNativeClose(): void {
    if (this.selectedReceipt()) {
      this.selectedReceipt.set(null);
    }
  }

  public onReceiptPointerDown(event: PointerEvent): void {
    const dialog = this.receiptDialogRef()?.nativeElement;
    if (dialog) {
      this.receiptStartedOutside = startDialogOutsidePointer(event, dialog);
    }
  }

  public onReceiptPointerUp(event: PointerEvent): void {
    const dialog = this.receiptDialogRef()?.nativeElement;
    if (dialog && finishDialogOutsidePointer(this.receiptStartedOutside, event, dialog)) {
      this.selectedReceipt.set(null);
    }
    this.receiptStartedOutside = false;
  }

  /**
   * Returns store context subtitle for headers and receipts.
   *
   * @returns Store context string.
   */
  public storeContext(): string {
    return this.authService.user()?.storeName || 'Mi tienda Credi';
  }

  /**
   * Returns authenticated client full name.
   *
   * @returns Client full name.
   */
  public clientFullName(): string {
    return this.authService.user()?.fullName || 'Cliente Credi';
  }

  /**
   * Queries GET /api/client/me/payments.
   */
  public loadPayments(): void {
    this.state.set('loading');
    this.errorMessage.set('');
    this.offlineEmptyCache.set(false);

    this.clientApi.getMyPayments().subscribe({
      next: (items) => {
        this.payments.set(items);
        this.state.set('ready');
      },
      error: (err: unknown) => {
        const isOfflineError =
          err instanceof HttpErrorResponse && err.status === 0 && this.connectivity.isOffline();
        this.offlineEmptyCache.set(isOfflineError);
        this.errorMessage.set(
          isOfflineError
            ? 'No pudimos cargar tu historial de pagos porque esta vista aun no se guardo en este dispositivo sin internet. Conéctate para sincronizarla; no perderas tu sesion.'
            : extractErrorMessage(err, 'No se pudo cargar tu historial de pagos.'),
        );
        this.state.set('error');
      },
    });
  }

  /**
   * Opens the printable receipt dialog for a specific payment record.
   *
   * @param record ClientPaymentRecord item.
   */
  public openReceipt(record: ClientPaymentRecord): void {
    this.selectedReceipt.set(record);
  }

  /**
   * Opens the browser print dialog for the selected payment receipt.
   */
  public printReceipt(): void {
    window.print();
  }

  /**
   * Translates PaymentMethod codes into Spanish labels.
   *
   * @param method PaymentMethod enum.
   * @returns Spanish payment tender label.
   */
  public methodLabel(method: PaymentMethod): string {
    return formatPaymentMethodLabel(method);
  }

  /**
   * Formats monetary amounts using Credi currency formatting.
   *
   * @param amount Monetary amount.
   * @param currency Currency code ('PEN' | 'USD').
   * @returns Formatted string.
   */
  public formatMoney(amount: number, currency: CurrencyCode = 'PEN'): string {
    return formatCurrency(amount, currency);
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

  /**
   * Formats ISO timestamp strings into DD/MM/YYYY HH:mm.
   *
   * @param isoValue ISO datetime string.
   * @returns Formatted date and time string.
   */
  public formatDateTime(isoValue: string): string {
    return formatDateTimeDDMMYYYY(isoValue);
  }
}
