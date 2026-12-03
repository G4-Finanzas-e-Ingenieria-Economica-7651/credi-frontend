import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, forkJoin, of, Subject, switchMap } from 'rxjs';
import { StoreCatalogApiService } from '../../../core/api/store-catalog-api.service';
import { StoreClientsApiService } from '../../../core/api/store-clients-api.service';
import { StoreOperationsApiService } from '../../../core/api/store-operations-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { OperationalClockService } from '../../../core/clock/operational-clock.service';
import {
  ClientDetail,
  ClientSummary,
  CreatePurchaseRequest,
  CurrencyCode,
  InstallmentScheduleItem,
  InstallmentSimulationResponse,
  PaymentModality,
  ProductItem,
  PurchaseRecord,
} from '../../../core/models/domain.models';
import { OfflineConnectivityService } from '../../../core/offline/offline-connectivity.service';
import {
  calculateCashFlowTcea,
  calculateSinglePaymentPreview,
  simulateOfflineFinancialPlan,
} from '../../../core/offline/offline-financial.util';
import {
  OfflineQueuedPurchase,
  OfflineQueueService,
  SyncedOfflinePurchaseNotice,
} from '../../../core/offline/offline-queue.service';
import {
  DEFAULT_PRODUCT_IMAGE_URL,
  extractErrorMessage,
  formatCurrency,
  formatDateDDMMYYYY,
  formatRatePercent,
  resolveProductImageUrl,
} from '../../../core/utils/format.util';
import { FieldHelpComponent } from '../../../shared/components/field-help/field-help.component';
import { OutlineIconComponent } from '../../../shared/components/outline-icon/outline-icon.component';
import { ShellLayoutComponent } from '../../../shared/components/shell-layout/shell-layout.component';
import { UiStateComponent } from '../../../shared/components/ui-state/ui-state.component';
import {
  CyclePreviewResult,
  formatInstallmentPlanLabel,
  normalizeText,
  resolveCyclePreview,
} from '../../../shared/utils/ops-format.util';

interface CartLine {
  product: ProductItem;
  quantity: number;
}

interface PosDraftSnapshot {
  clientId: string;
  modality: PaymentModality;
  installments: number;
  items: { productId: string; quantity: number }[];
}

const DEFAULT_POS_CATEGORIES = ['Abarrotes', 'Lácteos', 'Limpieza', 'Bebidas'];
const POS_DRAFT_STORAGE_KEY = 'credi_pos_draft_v1';

/**
 * Screen 5: Store Point of Sale (Venta a credito) with offline queuing, fractional units,
 * modality exclusivity guards, and responsive 2-row cart layout.
 */
@Component({
  selector: 'app-pos-page',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    OutlineIconComponent,
    ShellLayoutComponent,
    FieldHelpComponent,
    UiStateComponent,
  ],
  template: `
    <app-shell-layout pageTitle="Venta a credito" [contextSubtitle]="storeName()">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <p class="text-xs font-medium text-slate tabular-nums">
            {{ storeName() }} · {{ todayLabel() }}
          </p>
          <h1 class="text-2xl font-extrabold text-ink tracking-tight">Venta a credito</h1>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          @if (operationalClock.isFixedClock()) {
            <span
              data-testid="pos-fixed-clock-badge"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border bg-white text-xs font-semibold text-slate tabular-nums"
            >
              <app-outline-icon name="clock" [size]="14"></app-outline-icon>
              <span>Fecha operativa: {{ operationalClock.operationalDateLabel() }}</span>
            </span>
          }
          <span
            data-testid="pos-online-badge"
            class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-bold"
            [class.bg-emerald-soft]="connectivity.isOnline()"
            [class.border-emerald-ring]="connectivity.isOnline()"
            [class.text-emerald]="connectivity.isOnline()"
            [class.bg-grace-bg]="connectivity.isOffline()"
            [class.border-grace-border]="connectivity.isOffline()"
            [class.text-grace-text]="connectivity.isOffline()"
          >
            <app-outline-icon
              [name]="connectivity.isOnline() ? 'cloud' : 'disconnected'"
              [size]="15"
            ></app-outline-icon>
            <span>{{ connectivity.isOnline() ? 'En linea' : 'Sin conexion' }}</span>
          </span>
        </div>
      </div>

      @if (pageState() === 'loading') {
        <app-ui-state mode="loading" title="Preparando punto de venta..." testIdPrefix="pos-page" />
      } @else if (pageState() === 'error') {
        <app-ui-state
          mode="error"
          title="No se pudo cargar el punto de venta"
          [message]="pageError()"
          testIdPrefix="pos-page"
          (action)="loadInitialData()"
        />
      } @else if (clients().length === 0) {
        <app-ui-state
          mode="empty"
          title="No hay clientes registrados todavia"
          message="Registra primero un cliente con su linea de credito para poder vender fiado desde el POS."
          actionLabel="Registrar cliente"
          testIdPrefix="pos-clients"
          (action)="goToClients()"
        />
      } @else {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Left Column: Cliente + Product Search + Catalog Cards -->
          <section class="lg:col-span-7 space-y-5 min-w-0">
            <!-- Cliente Card -->
            <div class="credi-card p-4 sm:p-5 space-y-3">
              <div class="flex items-center justify-between gap-2">
                <label for="pos-client-select" class="text-sm font-bold text-ink">
                  Cliente
                </label>
                <app-field-help
                  title="Cliente"
                  description="Selecciona al cliente que realiza la compra. Verifica su credito disponible y la fecha limite de pago antes de confirmar."
                  fieldKey="pos-client"
                />
              </div>

              <select
                id="pos-client-select"
                [ngModel]="selectedClientId()"
                (ngModelChange)="onClientChange($event)"
                data-testid="pos-client-select"
                class="credi-input font-semibold"
              >
                @for (client of clients(); track client.id) {
                  <option [value]="client.id">
                    {{ client.fullName }} · {{ client.documentNumber }}
                    {{ client.status === 'BLOQUEADO' ? '(BLOQUEADO)' : '' }}
                  </option>
                }
              </select>

              @if (selectedClient(); as client) {
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                  <div class="flex flex-wrap items-center gap-3 text-slate">
                    <span>
                      Disponible:
                      <strong
                        data-testid="pos-client-available"
                        class="text-ink font-bold"
                        [class.text-danger]="isClientBlocked()"
                      >
                        {{ formatMoney(client.availableCredit, client.currency) }}
                      </strong>
                    </span>
                    <span>
                      TEA:
                      <strong class="text-ink">{{ formatRate(client.compAnnualEffectiveRateDecimal) }}</strong>
                    </span>
                    <span>
                      Corte dia {{ padDay(client.cutoffDay) }} · Pago dia {{ padDay(client.paymentDay) }}
                    </span>
                  </div>

                  <span
                    class="px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                    [class.bg-emerald-soft]="client.healthStatus === 'AL_DIA'"
                    [class.text-emerald]="client.healthStatus === 'AL_DIA'"
                    [class.bg-grace-bg]="client.healthStatus === 'CON_ATRASO'"
                    [class.text-grace-text]="client.healthStatus === 'CON_ATRASO'"
                    [class.bg-danger-bg]="client.healthStatus === 'BLOQUEADO'"
                    [class.text-danger]="client.healthStatus === 'BLOQUEADO'"
                  >
                    {{
                      client.healthStatus === 'AL_DIA'
                        ? 'Al dia'
                        : client.healthStatus === 'CON_ATRASO'
                          ? 'Con atraso'
                          : 'Bloqueado'
                    }}
                  </span>
                </div>

                @if (isClientBlocked()) {
                  <div
                    role="alert"
                    data-testid="pos-client-blocked-alert"
                    class="rounded-[10px] border border-danger-border bg-danger-bg p-3.5 flex items-start gap-2.5"
                  >
                    <app-outline-icon
                      name="warning"
                      [size]="18"
                      class="text-danger shrink-0 mt-0.5"
                    ></app-outline-icon>
                    <div class="text-xs text-danger space-y-0.5">
                      <p class="font-bold">
                        Cliente {{ client.status === 'INACTIVO' ? 'inactivo' : 'BLOQUEADO' }}
                      </p>
                      <p>
                        No puede registrar nuevas compras a credito hasta regularizar sus listas vencidas.
                      </p>
                    </div>
                  </div>
                }
              }
            </div>

            <!-- Product Search & Active Catalog -->
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <label for="pos-product-search" class="text-sm font-bold text-ink">
                  Buscar producto
                </label>
                <app-field-help
                  title="Buscar producto"
                  description="Filtra por nombre, marca o codigo. Respeta la modalidad permitida de cada producto."
                  fieldKey="pos-product-search"
                />
              </div>

              <search aria-label="Buscar productos en punto de venta">
                <div class="credi-input-group">
                  <span class="credi-input-group-addon">
                    <app-outline-icon name="search" [size]="18"></app-outline-icon>
                  </span>
                  <input
                    id="pos-product-search"
                    type="search"
                    [ngModel]="productSearch()"
                    (ngModelChange)="productSearch.set($event)"
                    placeholder="Nombre, marca o codigo"
                    autocorrect="off"
                    autocapitalize="none"
                    spellcheck="false"
                    data-testid="pos-product-search-input"
                    class="credi-input-group-control"
                  />
                </div>
              </search>

              <!-- Dynamic Category Filter Chips -->
              <div
                class="flex flex-wrap items-center gap-1.5"
                role="tablist"
                aria-label="Filtrar catalogo por categoria"
              >
                @for (cat of categoryChips(); track cat) {
                  <button
                    type="button"
                    role="tab"
                    [attr.aria-selected]="selectedCategory() === cat"
                    (click)="selectedCategory.set(cat)"
                    [attr.data-testid]="'pos-cat-' + cat"
                    class="min-h-[44px] px-4 rounded-full text-xs font-semibold border transition-colors"
                    [class.bg-emerald]="selectedCategory() === cat"
                    [class.text-white]="selectedCategory() === cat"
                    [class.border-emerald]="selectedCategory() === cat"
                    [class.bg-white]="selectedCategory() !== cat"
                    [class.text-slate]="selectedCategory() !== cat"
                    [class.border-border]="selectedCategory() !== cat"
                  >
                    {{ cat }}
                  </button>
                }
              </div>

              @if (filteredProducts().length === 0) {
                <app-ui-state
                  mode="empty"
                  title="Sin productos activos en esta vista"
                  [message]="
                    productSearch() || selectedCategory() !== 'Todos'
                      ? 'Ningun producto activo coincide con tu busqueda.'
                      : 'Registra o activa productos en el Catalogo para vender a credito.'
                  "
                  [actionLabel]="
                    productSearch() || selectedCategory() !== 'Todos' ? 'Limpiar filtros' : 'Ir a Catalogo'
                  "
                  testIdPrefix="pos-products"
                  (action)="handleEmptyProductsAction()"
                />
              } @else {
                <div
                  class="credi-product-list lg:max-h-[560px] lg:overflow-y-auto lg:pr-1"
                  data-testid="pos-product-list"
                >
                  @for (product of filteredProducts(); track product.id) {
                    <article
                      [attr.data-testid]="'pos-product-card-' + product.code"
                      class="credi-card p-3.5 flex items-center justify-between gap-3"
                      [class.opacity-75]="product.status === 'AGOTADO'"
                    >
                      <div class="credi-product-card-layout flex-1">
                        <img
                          [src]="productImage(product)"
                          [alt]="product.description"
                          width="48"
                          height="48"
                          decoding="async"
                          [attr.loading]="$index >= 4 ? 'lazy' : null"
                          (error)="onProductImageError($event)"
                          class="w-12 h-12 aspect-square rounded-[10px] border border-border object-cover shrink-0 bg-paper"
                        />
                        <div class="min-w-0">
                          <div class="flex flex-wrap items-center gap-1.5">
                            <h2 class="text-sm font-bold text-ink leading-snug break-words">
                              {{ product.description }}
                            </h2>
                            @if (product.status === 'AGOTADO') {
                              <span
                                [attr.data-testid]="'pos-product-agotado-badge-' + product.code"
                                class="inline-flex items-center px-2 py-0.5 rounded-[6px] text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 shrink-0"
                              >
                                Agotado
                              </span>
                            }
                          </div>
                          <p class="text-xs text-slate tabular-nums mt-0.5">
                            Credito
                            <strong class="text-ink">{{ formatMoney(product.creditPrice, currentCurrency()) }}</strong>
                            @if (!product.allowsSinglePayment && product.allowsInstallments) {
                              · <span class="font-semibold text-emerald">solo en cuotas</span>
                            } @else if (product.allowsInstallments) {
                              · contado {{ formatMoney(product.cashPrice, currentCurrency()) }}
                            } @else {
                              · <span class="font-semibold text-grace-text">solo fin de mes</span>
                            }
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        (click)="addToCart(product)"
                        [disabled]="isClientBlocked() || product.status === 'AGOTADO'"
                        [attr.title]="product.status === 'AGOTADO' ? 'Producto agotado' : null"
                        [attr.aria-label]="
                          product.status === 'AGOTADO'
                            ? 'Producto agotado: ' + product.description
                            : 'Agregar ' + product.description + ' al carrito'
                        "
                        [attr.data-testid]="'pos-add-product-' + product.code"
                        class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] border border-border bg-white text-ink hover:border-emerald hover:bg-emerald-soft hover:text-emerald transition-colors disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                      >
                        <app-outline-icon name="plus" [size]="18"></app-outline-icon>
                      </button>
                    </article>
                  }
                </div>
              }
            </div>
          </section>

          <!-- Right Column: Compra actual Cart + Modality + Credit Validation -->
          <section class="lg:col-span-5 space-y-4 min-w-0">
            <div id="pos-cart-panel" class="credi-card p-5 space-y-4" data-testid="pos-cart-panel">
              <div class="flex items-center justify-between gap-2 pb-3 border-b border-border">
                <div class="flex items-center gap-2 min-w-0">
                  <app-outline-icon
                    name="billing"
                    [size]="18"
                    class="text-emerald shrink-0"
                  ></app-outline-icon>
                  <h2
                    id="pos-cart-heading"
                    tabindex="-1"
                    class="text-base font-extrabold text-ink truncate focus:outline-none"
                  >
                    {{ lastPurchase() ? 'Compra actual · ' + lastPurchase()?.ticketCode : 'Compra actual' }}
                  </h2>
                </div>
                <span
                  data-testid="pos-cart-count"
                  class="text-xs font-semibold text-muted tabular-nums shrink-0"
                >
                  {{ cartItems().length }} {{ cartItems().length === 1 ? 'item' : 'items' }}
                </span>
              </div>

              @if (cartItems().length === 0) {
                <div class="py-5 text-center space-y-1" data-testid="pos-cart-empty">
                  <p class="text-sm font-semibold text-slate">Tu carrito esta vacio</p>
                  <p class="text-xs text-muted">
                    Toca el boton + en los productos del catalogo para armar la venta a credito.
                  </p>
                </div>
              } @else {
                <div class="space-y-3" data-testid="pos-cart-items">
                  @for (line of cartItems(); track line.product.id) {
                    <div
                      [attr.data-testid]="'pos-cart-item-' + line.product.code"
                      class="rounded-[10px] border border-border bg-paper/60 p-3 space-y-2"
                    >
                      <!-- Row 1: Full product description + formatted line subtotal -->
                      <div class="flex items-start justify-between gap-3">
                        <p class="text-sm font-bold text-ink leading-snug break-words min-w-0 flex-1">
                          {{ line.product.description }}
                        </p>
                        <p class="text-sm font-extrabold text-ink tabular-nums shrink-0">
                          {{ formatMoney(line.product.creditPrice * line.quantity, currentCurrency()) }}
                        </p>
                      </div>

                      <!-- Row 2: Unit price + modality tag + fractional/stepper controls -->
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <p class="text-[11px] text-slate tabular-nums">
                          {{ formatMoney(line.product.creditPrice, currentCurrency()) }} / {{ line.product.unitOfMeasure }}
                          @if (!line.product.allowsSinglePayment && line.product.allowsInstallments) {
                            · <span class="text-emerald font-semibold">solo en cuotas</span>
                          } @else if (!line.product.allowsInstallments) {
                            · <span class="text-grace-text font-semibold">solo fin de mes</span>
                          }
                        </p>

                        <div class="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            (click)="decrementItem(line.product.id)"
                            [attr.aria-label]="'Reducir cantidad de ' + line.product.description"
                            [attr.data-testid]="'pos-cart-dec-' + line.product.code"
                            class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[8px] border border-border bg-white text-ink hover:bg-gray-50"
                          >
                            <app-outline-icon name="horizontal-rule" [size]="15"></app-outline-icon>
                          </button>

                          <input
                            type="number"
                            [attr.min]="isFractionalUnit(line.product.unitOfMeasure) ? '0.001' : '1'"
                            [attr.step]="isFractionalUnit(line.product.unitOfMeasure) ? '0.001' : '1'"
                            inputmode="decimal"
                            [value]="qtyInputDisplay(line)"
                            (input)="onCartQtyInput(line.product.id, $event)"
                            (blur)="onCartQtyBlur(line.product.id, $event)"
                            [attr.aria-label]="'Cantidad de ' + line.product.description"
                            [attr.data-testid]="'pos-cart-qty-input-' + line.product.code"
                            class="w-[4.25rem] min-h-[44px] px-1.5 text-center text-base font-bold text-ink bg-white border border-border rounded-[8px] tabular-nums"
                          />

                          <span
                            class="sr-only"
                            [attr.data-testid]="'pos-cart-qty-' + line.product.code"
                          >
                            {{ formatQtyDisplay(line.quantity) }}
                          </span>

                          <button
                            type="button"
                            (click)="addToCart(line.product)"
                            [attr.aria-label]="'Aumentar cantidad de ' + line.product.description"
                            [attr.data-testid]="'pos-cart-inc-' + line.product.code"
                            class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[8px] border border-border bg-white text-ink hover:bg-gray-50"
                          >
                            <app-outline-icon name="plus" [size]="15"></app-outline-icon>
                          </button>

                          <button
                            type="button"
                            (click)="removeItem(line.product.id)"
                            [attr.aria-label]="'Quitar ' + line.product.description"
                            [attr.data-testid]="'pos-cart-remove-' + line.product.code"
                            class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[8px] text-muted hover:text-danger hover:bg-danger-bg"
                          >
                            <app-outline-icon name="trash" [size]="15"></app-outline-icon>
                          </button>
                        </div>
                      </div>
                    </div>
                  }
                </div>
              }

              <!-- Cut-off Cycle Notice -->
              @if (cyclePreview(); as cycle) {
                <div
                  data-testid="pos-cutoff-notice"
                  class="rounded-[10px] border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-slate leading-relaxed tabular-nums"
                >
                  @if (!cycle.isAfterCutoff) {
                    Compra antes del corte del
                    <strong class="text-ink">{{ cycle.cutoffDateDDMM }}</strong>: entra en la lista
                    con fecha de pago <strong class="text-ink">{{ cycle.paymentDateDDMMYYYY }}</strong>.
                  } @else {
                    Compra despues del corte del mes: entra en el ciclo del
                    <strong class="text-ink">{{ cycle.cutoffDateDDMM }}</strong> con fecha de pago
                    <strong class="text-ink">{{ cycle.paymentDateDDMMYYYY }}</strong>.
                  }
                </div>
              }

              <!-- Mixed-modality Cart Conflict Alert -->
              @if (modalityConflictMessage(); as conflictMsg) {
                <div
                  role="alert"
                  data-testid="pos-modality-conflict-alert"
                  class="rounded-[10px] border border-danger-border bg-danger-bg p-3 flex items-start gap-2 text-xs font-semibold text-danger"
                >
                  <app-outline-icon name="warning" [size]="16" class="shrink-0 mt-0.5"></app-outline-icon>
                  <span>{{ conflictMsg }}</span>
                </div>
              }

              <!-- Modality Selector -->
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-sm font-bold text-ink">Modalidad de pago</span>
                  <app-field-help
                    title="Modalidad de pago"
                    description="Pago unico cobra todo en la fecha de pago del ciclo. En cuotas aplica el metodo frances vencido (requiere que todos los productos admitan cuotas)."
                    fieldKey="pos-modality"
                  />
                </div>

                <div class="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    (click)="selectModality('PAGO_UNICO')"
                    [disabled]="!canUseSinglePayment()"
                    data-testid="pos-modality-single"
                    class="min-h-[68px] p-3 rounded-[10px] border text-left transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    [class.border-2]="modality() === 'PAGO_UNICO'"
                    [class.border-emerald]="modality() === 'PAGO_UNICO'"
                    [class.bg-emerald-soft]="modality() === 'PAGO_UNICO'"
                    [class.border-border]="modality() !== 'PAGO_UNICO'"
                    [class.bg-white]="modality() !== 'PAGO_UNICO'"
                  >
                    <p class="text-sm font-bold text-ink">Pago unico</p>
                    <p class="text-xs text-slate tabular-nums mt-0.5">
                      @if (!canUseSinglePayment()) {
                        No habilitado
                      } @else {
                        Todo el {{ cyclePreview()?.paymentDateDDMMYYYY || '-' }}
                      }
                    </p>
                  </button>

                  <button
                    type="button"
                    (click)="selectModality('CUOTAS')"
                    [disabled]="!canUseInstallments()"
                    data-testid="pos-modality-installments"
                    class="min-h-[68px] p-3 rounded-[10px] border text-left transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    [class.border-2]="modality() === 'CUOTAS'"
                    [class.border-emerald]="modality() === 'CUOTAS'"
                    [class.bg-emerald-soft]="modality() === 'CUOTAS'"
                    [class.border-border]="modality() !== 'CUOTAS'"
                    [class.bg-white]="modality() !== 'CUOTAS'"
                  >
                    <p class="text-sm font-bold text-ink">En cuotas</p>
                    <p class="text-xs text-slate tabular-nums mt-0.5">
                      @if (simulatingPreview()) {
                        Calculando...
                      } @else if (simulationPreview(); as sim) {
                        {{ formatInstallmentPreview(sim) }}
                      } @else if (!canUseInstallments()) {
                        No habilitado
                      } @else {
                        {{ installments() }} cuotas mensuales
                      }
                    </p>
                  </button>
                </div>

                @if (singlePayBlockReason(); as singleReason) {
                  <p
                    data-testid="pos-single-pay-disabled-note"
                    class="text-xs text-emerald bg-emerald-soft border border-emerald/25 rounded-[8px] px-3 py-2"
                  >
                    {{ singleReason }}
                  </p>
                }

                @if (installmentBlockReason(); as instReason) {
                  <p
                    data-testid="pos-modality-disabled-note"
                    class="text-xs text-grace-text bg-grace-bg border border-grace-border rounded-[8px] px-3 py-2"
                  >
                    {{ instReason }}
                  </p>
                }
              </div>

              <!-- Number of Installments Selector -->
              @if (modality() === 'CUOTAS' && canUseInstallments()) {
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between gap-2">
                    <label for="pos-installments-select" class="text-sm font-bold text-ink">
                      Numero de cuotas
                    </label>
                    <app-field-help
                      title="Numero de cuotas"
                      description="Elige entre 2 cuotas y el plazo maximo aprobado para este cliente. La primera cuota vence un mes despues del dia de pago del ciclo."
                      fieldKey="pos-installments"
                    />
                  </div>

                  <select
                    id="pos-installments-select"
                    [ngModel]="installments()"
                    (ngModelChange)="onInstallmentsChange($event)"
                    data-testid="pos-installments-select"
                    class="credi-input tabular-nums font-semibold"
                  >
                    @for (count of availableInstallmentCounts(); track count) {
                      <option [ngValue]="count">
                        {{ count }} cuotas (desde el {{ firstInstallmentDateLabel() }})
                      </option>
                    }
                  </select>

                  <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span>
                      Maximo {{ selectedClient()?.maxInstallments ?? 1 }} para este cliente
                    </span>
                    <button
                      type="button"
                      (click)="openSimulatorFromPos()"
                      [disabled]="cartTotal() <= 0"
                      data-testid="pos-view-schedule-btn"
                      class="min-h-[44px] px-2 font-bold text-emerald hover:underline disabled:opacity-45"
                    >
                      Ver cronograma completo -&gt;
                    </button>
                  </div>

                  <label class="flex items-center gap-2.5 min-h-[44px] px-2.5 rounded-[10px] border border-border bg-paper/70 cursor-pointer text-xs font-medium text-ink">
                    <input
                      type="checkbox"
                      [ngModel]="applyGracePeriod()"
                      (ngModelChange)="onGracePeriodToggle($event)"
                      data-testid="pos-grace-toggle"
                      class="w-4 h-4 accent-emerald rounded border-border shrink-0"
                    />
                    <span>Aplicar periodo de gracia hasta pago del ciclo</span>
                  </label>

                  @if (cartTotal() > 0 && simulationPreview(); as sim) {
                    <div
                      data-testid="pos-installment-audit-summary"
                      class="rounded-[10px] border border-border bg-paper/80 p-3.5 space-y-3 text-xs tabular-nums"
                    >
                      <div class="flex items-center justify-between gap-2">
                        <p class="font-extrabold text-ink">Auditoría financiera (Método francés)</p>
                        <span class="text-[11px] font-semibold text-muted">360/30</span>
                      </div>

                      <div class="grid grid-cols-2 gap-2.5">
                        <div class="rounded-[8px] border border-border bg-white p-2.5">
                          <p class="text-[11px] text-muted">Días de gracia total</p>
                          <p class="font-bold text-ink mt-0.5">
                            {{ sim.graceDays === 0 ? '0 días (sin gracia)' : sim.graceDays + ' días' }}
                          </p>
                          <p class="text-[11px] text-slate mt-0.5">
                            Fin de gracia: {{ graceEndDateLabel(sim) }}
                          </p>
                        </div>
                        <div class="rounded-[8px] border border-border bg-white p-2.5">
                          <p class="text-[11px] text-muted">Saldo capitalizado (P')</p>
                          <p class="font-bold text-ink mt-0.5">
                            {{ formatMoney(sim.capitalizedPrincipal, currentCurrency()) }}
                          </p>
                        </div>
                        <div class="rounded-[8px] border border-border bg-white p-2.5">
                          <p class="text-[11px] text-muted">TEM (7 decimales)</p>
                          <p data-testid="pos-audit-tem" class="font-bold text-ink mt-0.5">
                            {{ sim.displayRates ? sim.displayRates.tem + ' %' : formatRateDecimals(sim.tem, 7) }}
                          </p>
                        </div>
                        <div class="rounded-[8px] border border-border bg-white p-2.5">
                          <p class="text-[11px] text-muted">Cuota mensual (R)</p>
                          <p class="font-bold text-emerald mt-0.5">
                            {{ formatMoney(sim.constantInstallment, currentCurrency()) }}
                          </p>
                          <p class="text-[11px] text-slate mt-0.5">
                            1.ª cuota vence: {{ firstInstallmentDateLabel() }}
                          </p>
                        </div>
                        <div class="rounded-[8px] border border-border bg-white p-2.5">
                          <p class="text-[11px] text-muted">Total intereses</p>
                          <p class="font-bold text-ink mt-0.5">
                            {{ formatMoney(sim.totalInterest, currentCurrency()) }}
                          </p>
                        </div>
                        <div class="rounded-[8px] border border-border bg-white p-2.5">
                          <p class="text-[11px] text-muted">TCEA (sin comisiones)</p>
                          <p data-testid="pos-audit-tcea" class="font-bold text-ink mt-0.5">
                            {{ sim.displayRates ? sim.displayRates.tcea + ' %' : formatRateDecimals(effectiveTceaDecimal(sim), 7) }}
                          </p>
                        </div>
                      </div>

                      <details class="rounded-[8px] border border-border bg-white">
                        <summary
                          data-testid="pos-audit-schedule-toggle"
                          class="min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-emerald cursor-pointer list-none"
                        >
                          <span>Ver cronograma ({{ installmentRows(sim).length }} cuotas)</span>
                          <app-outline-icon name="caret-down" [size]="15"></app-outline-icon>
                        </summary>
                        <div class="p-2.5 pt-0 border-t border-border">
                          <div
                            tabindex="0"
                            role="region"
                            aria-label="Cronograma de amortización en cuotas"
                            data-testid="pos-audit-schedule-table"
                            class="credi-responsive-table-wrap pt-2"
                          >
                            <table class="credi-responsive-table text-[11px] tabular-nums">
                              <thead class="bg-paper text-left font-bold text-muted border-b border-border">
                                <tr>
                                  <th scope="col" class="py-1.5 px-2">Cuota #</th>
                                  <th scope="col" class="py-1.5 px-2">Vence</th>
                                  <th scope="col" class="py-1.5 px-2 text-right">Capital</th>
                                  <th scope="col" class="py-1.5 px-2 text-right">Interés</th>
                                  <th scope="col" class="py-1.5 px-2 text-right">Importe</th>
                                  <th scope="col" class="py-1.5 px-2 text-right">Saldo</th>
                                </tr>
                              </thead>
                              <tbody class="divide-y divide-border">
                                @for (row of sim.schedule; track row.period + '-' + row.dueDate) {
                                  <tr>
                                    <th scope="row" class="py-1.5 px-2 font-bold text-ink text-left">
                                      {{ row.isGrace ? 'Gracia' : 'Cuota ' + row.period }}
                                    </th>
                                    <td data-label="Vence" class="py-1.5 px-2 text-slate">
                                      {{ formatDate(row.dueDate) }}
                                    </td>
                                    <td data-label="Capital" class="py-1.5 px-2 text-right text-ink">
                                      {{ formatMoney(row.amortization, currentCurrency()) }}
                                    </td>
                                    <td data-label="Interés" class="py-1.5 px-2 text-right text-ink">
                                      {{ formatMoney(row.interest, currentCurrency()) }}
                                    </td>
                                    <td data-label="Importe" class="py-1.5 px-2 text-right font-bold text-ink">
                                      {{ formatMoney(row.payment, currentCurrency()) }}
                                    </td>
                                    <td data-label="Saldo" class="py-1.5 px-2 text-right text-slate">
                                      {{ formatMoney(row.balance, currentCurrency()) }}
                                    </td>
                                  </tr>
                                }
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </details>
                    </div>
                  }
                </div>
              } @else if (modality() === 'PAGO_UNICO' && cartTotal() > 0 && singlePaymentPreview(); as sp) {
                <div
                  data-testid="pos-single-payment-audit"
                  class="rounded-[10px] border border-border bg-paper/80 p-3.5 space-y-2 text-xs tabular-nums"
                >
                  <p class="font-extrabold text-ink">Detalle de pago único</p>
                  <div class="grid grid-cols-3 gap-2">
                    <div>
                      <p class="text-[11px] text-muted">Fecha de compra</p>
                      <p class="font-bold text-ink">{{ singlePurchaseDateLabel() }}</p>
                    </div>
                    <div>
                      <p class="text-[11px] text-muted">Fecha límite</p>
                      <p class="font-bold text-ink">{{ formatDate(sp.paymentDateIso) }}</p>
                    </div>
                    <div>
                      <p class="text-[11px] text-muted">Días al venc.</p>
                      <p class="font-bold text-ink">{{ sp.elapsedDays }} días</p>
                    </div>
                  </div>
                  <p class="text-[11px] text-slate leading-relaxed">
                    Si paga anticipadamente, solo se cobra interés por los días reales transcurridos (0 días hoy = {{ formatMoney(0, currentCurrency()) }}).
                  </p>
                </div>
              }

              <!-- Total Summary & Credit Line Validation -->
              <div class="pt-3 border-t border-border space-y-3">
                <div class="flex items-baseline justify-between gap-2">
                  <span class="text-sm font-semibold text-slate">Total al credito</span>
                  <span
                    data-testid="pos-cart-total"
                    class="text-2xl font-extrabold text-ink tabular-nums"
                  >
                    {{ formatMoney(cartTotal(), currentCurrency()) }}
                  </span>
                </div>

                @if (selectedClient(); as client) {
                  @if (cartTotal() > 0 && !isClientBlocked() && !exceedsAvailableCredit()) {
                    <div
                      data-testid="pos-validation-ok"
                      class="rounded-[10px] border border-emerald-ring bg-emerald-soft p-3 text-xs text-emerald leading-relaxed tabular-nums"
                    >
                      <strong>Linea aprobada.</strong>
                      {{ formatMoney(pendingCreditExposure(), client.currency) }} &lt;= disponible
                      {{ formatMoney(client.availableCredit, client.currency) }}. Nuevo disponible:
                      <strong>{{ formatMoney(projectedAvailableCredit(), client.currency) }}</strong>
                      @if (modality() === 'CUOTAS' && simulationPreview(); as sim) {
                        (las {{ installments() }} cuotas suman
                        {{ formatMoney(sim.totalPayable, client.currency) }}).
                      } @else if (modality() === 'PAGO_UNICO' && singlePaymentPreview(); as sp) {
                        (capital {{ formatMoney(sp.principal, client.currency) }} + interes
                        {{ formatMoney(sp.interest, client.currency) }}).
                      }
                    </div>
                  } @else if (!isClientBlocked() && exceedsAvailableCredit()) {
                    <div
                      role="alert"
                      data-testid="pos-validation-rejected"
                      class="rounded-[10px] border border-danger-border bg-danger-bg p-3 text-xs text-danger leading-relaxed tabular-nums"
                    >
                      <strong>Linea insuficiente.</strong> Excedente:
                      <strong>{{ formatMoney(creditExcessAmount(), client.currency) }}</strong>
                      (el total con interes de {{ formatMoney(pendingCreditExposure(), client.currency) }} supera el
                      disponible de {{ formatMoney(client.availableCredit, client.currency) }}).
                    </div>
                  }
                }
              </div>

              @if (submitError()) {
                <div
                  role="alert"
                  data-testid="pos-purchase-error"
                  class="rounded-[10px] border border-danger-border bg-danger-bg p-3 flex items-start gap-2 text-xs font-medium text-danger"
                >
                  <app-outline-icon
                    name="warning"
                    [size]="16"
                    class="shrink-0 mt-0.5"
                  ></app-outline-icon>
                  <span>{{ submitError() }}</span>
                </div>
              }

              @if (queuedOfflineNotice(); as queued) {
                <div
                  role="status"
                  data-testid="pos-offline-queued-banner"
                  class="rounded-[10px] border border-grace-border bg-grace-bg p-3.5 space-y-1.5 text-xs text-ink"
                >
                  <div class="flex items-start gap-2">
                    <app-outline-icon
                      name="clock"
                      [size]="18"
                      class="text-grace-text shrink-0 mt-0.5"
                    ></app-outline-icon>
                    <div class="space-y-0.5">
                      <p class="font-bold text-grace-text">
                        Venta guardada localmente sin conexion
                      </p>
                      <p class="tabular-nums">
                        Cliente: <strong>{{ queued.clientName }}</strong> ·
                        {{ formatMoney(queued.totalAmount, queued.currency) }}
                      </p>
                      <p class="text-slate">
                        Se sincronizara automaticamente cuando recuperes conexion a internet.
                      </p>
                    </div>
                  </div>
                </div>
              }

              @if (syncedOfflineNotice(); as synced) {
                <div
                  role="status"
                  aria-live="polite"
                  data-testid="pos-offline-synced-banner"
                  class="rounded-[10px] border border-emerald-ring bg-emerald-soft p-3.5 flex items-start gap-2 text-xs text-ink"
                >
                  <app-outline-icon
                    name="done"
                    [size]="18"
                    class="text-emerald shrink-0 mt-0.5"
                  ></app-outline-icon>
                  <div class="space-y-0.5">
                    <p class="font-bold text-emerald">
                      Venta sincronizada: Ticket {{ synced.ticketCode }} confirmado
                    </p>
                    <p class="tabular-nums text-slate">
                      {{ synced.clientName }} · {{ formatMoney(synced.totalCredit, currentCurrency()) }}
                    </p>
                  </div>
                </div>
              }

              @if (lastPurchase(); as record) {
                <div
                  data-testid="pos-purchase-success"
                  class="rounded-[10px] border border-emerald-ring bg-emerald-soft p-3.5 space-y-2 text-xs text-ink"
                >
                  <div class="flex items-start gap-2">
                    <app-outline-icon
                      name="done"
                      [size]="18"
                      class="text-emerald shrink-0 mt-0.5"
                    ></app-outline-icon>
                    <div class="space-y-1">
                      <p class="font-bold text-emerald">
                        Compra registrada · {{ record.ticketCode }}
                      </p>
                      <p class="tabular-nums">
                        Total: <strong>{{ formatMoney(record.totalCredit, record.currency) }}</strong>
                        · Primer pago: {{ formatDate(record.firstPaymentDate) }}
                      </p>
                      <p class="tabular-nums">
                        Nuevo disponible:
                        <strong class="text-emerald">
                          {{ formatMoney(record.newAvailableCredit, record.currency) }}
                        </strong>
                      </p>
                    </div>
                  </div>
                  <div class="flex flex-wrap gap-2 pt-1">
                    <a
                      [routerLink]="['/store/accounts', selectedClientId()]"
                      data-testid="pos-go-account-btn"
                      class="credi-btn-secondary text-xs"
                    >
                      Ver estado de cuenta
                    </a>
                  </div>
                </div>
              }

              <!-- Action Buttons -->
              <div class="space-y-2.5 pt-1">
                <button
                  type="button"
                  (click)="submitPurchase()"
                  [disabled]="!canSubmitPurchase()"
                  data-testid="pos-submit-btn"
                  class="credi-btn-primary w-full min-h-[48px]"
                >
                  {{
                    submitting()
                      ? 'Registrando compra...'
                      : connectivity.isOffline()
                        ? 'Guardar compra en cola offline'
                        : 'Registrar compra a credito'
                  }}
                </button>
                <button
                  type="button"
                  (click)="resetSale()"
                  data-testid="pos-cancel-btn"
                  class="credi-btn-secondary w-full"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </section>
        </div>

        @if (cartItems().length > 0) {
          <div
            data-testid="pos-mobile-cart-bar"
            style="bottom: calc(4.25rem + env(safe-area-inset-bottom, 0px));"
            class="lg:hidden fixed inset-x-3 z-20 rounded-[12px] border border-emerald-ring bg-white/95 backdrop-blur px-3.5 py-2 shadow-lg flex items-center justify-between gap-3"
          >
            <div class="min-w-0">
              <p class="text-[11px] font-semibold text-muted tabular-nums">
                {{ cartItems().length }} {{ cartItems().length === 1 ? 'item' : 'items' }}
              </p>
              <p class="text-sm font-extrabold text-ink tabular-nums truncate">
                {{ formatMoney(cartTotal(), currentCurrency()) }}
              </p>
            </div>
            <button
              type="button"
              (click)="jumpToCart()"
              data-testid="pos-mobile-jump-cart-btn"
              class="credi-btn-primary min-h-[44px] px-3.5 text-xs shrink-0"
            >
              Ver compra ({{ cartItems().length }})
            </button>
          </div>
        }
      }
    </app-shell-layout>
  `,
})
export class PosPageComponent implements OnInit {
  private readonly clientsApi = inject(StoreClientsApiService);
  private readonly catalogApi = inject(StoreCatalogApiService);
  private readonly opsApi = inject(StoreOperationsApiService);
  private readonly authService = inject(AuthService);
  public readonly operationalClock = inject(OperationalClockService);
  public readonly connectivity = inject(OfflineConnectivityService);
  private readonly offlineQueue = inject(OfflineQueueService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Store clients available for credit sales. */
  public readonly clients = signal<ClientSummary[]>([]);

  /** Active store products loaded from catalog. */
  public readonly products = signal<ProductItem[]>([]);

  /** Detailed record of the selected client including exact cutoffTime. */
  public readonly selectedClientDetail = signal<ClientDetail | null>(null);

  /** Currently selected client UUID. */
  public readonly selectedClientId = signal<string>('');

  /** Search input filter for active catalog products. */
  public readonly productSearch = signal('');

  /** Active category filter chip. */
  public readonly selectedCategory = signal('Todos');

  /** Current shopping cart line items. */
  public readonly cartItems = signal<CartLine[]>([]);

  /** Raw in-progress decimal string values keyed by product ID while typing. */
  public readonly qtyDrafts = signal<Record<string, string>>({});

  /** Chosen payment modality ('PAGO_UNICO' or 'CUOTAS'). */
  public readonly modality = signal<PaymentModality>('PAGO_UNICO');

  /** Selected number of installments when modality is 'CUOTAS'. */
  public readonly installments = signal<number>(3);

  /** Stable purchase timestamp shared between live preview simulation and final POS submission. */
  public readonly draftPurchaseDateTime = signal<string>('');

  /** Whether to capitalize cycle grace days before the first installment due date. */
  public readonly applyGracePeriod = signal<boolean>(true);

  /** Live French-method preview for current cart and installment count. */
  public readonly simulationPreview = signal<InstallmentSimulationResponse | null>(null);

  /** Whether installment preview simulation request is in flight. */
  public readonly simulatingPreview = signal(false);

  /** Page load state. */
  public readonly pageState = signal<'loading' | 'ready' | 'error'>('loading');

  /** Page initialization error message. */
  public readonly pageError = signal('');

  /** Submission in-progress flag. */
  public readonly submitting = signal(false);

  /** Submission error banner text. */
  public readonly submitError = signal<string | null>(null);

  /** Latest offline-queued purchase notice when disconnected. */
  public readonly queuedOfflineNotice = signal<OfflineQueuedPurchase | null>(null);

  /** Confirmation banner shown when a previously queued offline sale finishes syncing. */
  public readonly syncedOfflineNotice = signal<SyncedOfflinePurchaseNotice | null>(null);

  /** Latest successfully registered purchase receipt. */
  public readonly lastPurchase = signal<PurchaseRecord | null>(null);

  /** Currently selected ClientSummary resolved from clients(). */
  public readonly selectedClient = computed<ClientSummary | null>(() => {
    const id = this.selectedClientId();
    return this.clients().find((c) => c.id === id) ?? null;
  });

  /** Active currency code based on selected client. */
  public readonly currentCurrency = computed<CurrencyCode>(
    () => this.selectedClient()?.currency ?? 'PEN',
  );

  /** Whether the selected client is blocked or inactive and prohibited from buying. */
  public readonly isClientBlocked = computed(() => {
    const client = this.selectedClient();
    if (!client) {
      return false;
    }
    return (
      client.status === 'BLOQUEADO' ||
      client.status === 'INACTIVO' ||
      client.healthStatus === 'BLOQUEADO'
    );
  });

  /** Dynamic category filter tabs combining defaults and all catalog categories. */
  public readonly categoryChips = computed(() => {
    const base = ['Todos', ...DEFAULT_POS_CATEGORIES];
    const seen = new Set(base.map((c) => normalizeText(c)));
    for (const p of this.products()) {
      const norm = normalizeText(p.category);
      if (norm && !seen.has(norm)) {
        seen.add(norm);
        base.push(p.category);
      }
    }
    return base;
  });

  /** Filtered catalog products (ACTIVO and AGOTADO) matching search query and category chip. */
  public readonly filteredProducts = computed(() => {
    const query = normalizeText(this.productSearch());
    const cat = this.selectedCategory();
    const normCat = normalizeText(cat);

    return this.products().filter((p) => {
      if (p.status === 'BAJA') {
        return false;
      }
      if (cat !== 'Todos' && normalizeText(p.category) !== normCat) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        normalizeText(p.description).includes(query) ||
        normalizeText(p.code).includes(query) ||
        normalizeText(p.brand ?? '').includes(query)
      );
    });
  });

  /** Total credit principal across all cart items. */
  public readonly cartTotal = computed(() =>
    Number(
      this.cartItems()
        .reduce((sum, item) => sum + item.product.creditPrice * item.quantity, 0)
        .toFixed(2),
    ),
  );

  /** Cart item requiring solo en cuotas (allowsSinglePayment === false). */
  public readonly singlePayDisallowedItem = computed(
    () => this.cartItems().find((line) => !line.product.allowsSinglePayment) ?? null,
  );

  /** Cart item preventing installment financing (allowsInstallments === false). */
  public readonly nonInstallmentItem = computed(
    () => this.cartItems().find((line) => !line.product.allowsInstallments) ?? null,
  );

  /** Explanatory conflict message when cart mixes exclusive modalities or client cannot finance. */
  public readonly modalityConflictMessage = computed(() => {
    const singleDisabled = this.singlePayDisallowedItem();
    const instDisabled = this.nonInstallmentItem();
    const client = this.selectedClient();

    if (singleDisabled && instDisabled) {
      return `Conflicto de modalidad en carrito: "${singleDisabled.product.description}" es solo en cuotas y "${instDisabled.product.description}" es solo fin de mes. Quita uno para continuar.`;
    }
    if (singleDisabled && client && client.maxInstallments < 2) {
      return `"${singleDisabled.product.description}" requiere cuotas, pero ${client.firstName} solo tiene plazo de 1 mes.`;
    }
    return null;
  });

  /** Whether Pago unico is permitted by all cart items. */
  public readonly canUseSinglePayment = computed(
    () => !this.singlePayDisallowedItem() && !this.modalityConflictMessage(),
  );

  /** Whether the cart and client allow installment financing (>= 2 months). */
  public readonly canUseInstallments = computed(() => {
    const client = this.selectedClient();
    if (!client || client.maxInstallments < 2 || this.modalityConflictMessage()) {
      return false;
    }
    return this.nonInstallmentItem() === null;
  });

  /** Note explaining why Pago unico is disabled when cart contains a solo-cuotas item. */
  public readonly singlePayBlockReason = computed(() => {
    const restricted = this.singlePayDisallowedItem();
    if (!restricted || this.modalityConflictMessage()) {
      return null;
    }
    return `Pago unico deshabilitado: "${restricted.product.description}" se vende solo en cuotas.`;
  });

  /** Explanatory message when En cuotas modality is disabled. */
  public readonly installmentBlockReason = computed(() => {
    if (this.modalityConflictMessage()) {
      return null;
    }
    const client = this.selectedClient();
    if (client && client.maxInstallments < 2) {
      return `El plazo maximo autorizado para ${client.firstName} es 1 mes (solo pago unico).`;
    }
    const restricted = this.nonInstallmentItem();
    if (restricted) {
      return `En cuotas deshabilitado: "${restricted.product.description}" solo permite pago a fin de mes.`;
    }
    return null;
  });

  /** Valid installment counts (2..client.maxInstallments). */
  public readonly availableInstallmentCounts = computed(() => {
    const max = Math.max(2, this.selectedClient()?.maxInstallments ?? 2);
    return Array.from({ length: max - 1 }, (_, i) => i + 2);
  });

  /** Billing cycle preview resolved from client cutoffDay, cutoffTime, and paymentDay. */
  public readonly cyclePreview = computed<CyclePreviewResult | null>(() => {
    const client = this.selectedClient();
    if (!client) {
      return null;
    }
    const detail = this.selectedClientDetail();
    const cutoffTime =
      detail && detail.id === client.id ? detail.creditCondition.cutoffTime : '23:59:00';
    const referenceMoment = this.draftPurchaseDateTime() || this.operationalClock.now();
    return resolveCyclePreview(referenceMoment, client.cutoffDay, cutoffTime, client.paymentDay);
  });

  /** Local single-payment interest preview matching backend FinancialEngine.calculateSinglePaymentInterest. */
  public readonly singlePaymentPreview = computed(() => {
    const client = this.selectedClient();
    const total = this.cartTotal();
    if (!client || total <= 0) {
      return null;
    }
    const detail = this.selectedClientDetail();
    const cond = detail && detail.id === client.id ? detail.creditCondition : null;
    const referenceMoment =
      this.draftPurchaseDateTime() || this.operationalClock.nowLocalInputValue();
    return calculateSinglePaymentPreview({
      amount: total,
      purchaseDateTime: referenceMoment,
      cutoffDay: cond?.cutoffDay ?? client.cutoffDay,
      cutoffTime: cond?.cutoffTime ?? '23:59:00',
      paymentDay: cond?.paymentDay ?? client.paymentDay,
      rateType: cond?.compRateType ?? 'EFECTIVA',
      ratePeriod: cond?.compRatePeriod ?? 'ANUAL',
      rateDecimal: cond?.compRateDecimal ?? client.compAnnualEffectiveRateDecimal,
      capDays: cond?.compCapDays ?? null,
    });
  });

  /** Total debt commitment (principal + compensatory interest) deducted from availableCredit. */
  public readonly pendingCreditExposure = computed(() => {
    const total = this.cartTotal();
    if (total <= 0) {
      return 0;
    }
    if (this.modality() === 'CUOTAS') {
      const sim = this.simulationPreview();
      if (sim) {
        return sim.totalPayable;
      }
      const client = this.selectedClient();
      if (client && this.canUseInstallments()) {
        const refMoment =
          this.draftPurchaseDateTime() || this.operationalClock.nowLocalInputValue();
        return this.computeLocalPreview(
          client,
          total,
          this.installments(),
          refMoment,
          this.applyGracePeriod(),
        ).totalPayable;
      }
      return total;
    }
    return this.singlePaymentPreview()?.totalWithInterest ?? total;
  });

  /** Whether pending total exposure (principal + interest) exceeds available credit. */
  public readonly exceedsAvailableCredit = computed(() => {
    const client = this.selectedClient();
    if (!client) {
      return false;
    }
    return this.pendingCreditExposure() > client.availableCredit + 1e-9;
  });

  /** Positive excess amount when total credit exposure surpasses available credit. */
  public readonly creditExcessAmount = computed(() => {
    const client = this.selectedClient();
    if (!client) {
      return 0;
    }
    return Math.max(0, Number((this.pendingCreditExposure() - client.availableCredit).toFixed(2)));
  });

  /** Projected remaining credit line after registering the pending purchase. */
  public readonly projectedAvailableCredit = computed(() => {
    const client = this.selectedClient();
    if (!client) {
      return 0;
    }
    return Math.max(0, Number((client.availableCredit - this.pendingCreditExposure()).toFixed(2)));
  });

  /** Whether the sale can be submitted online or queued offline safely. */
  public readonly canSubmitPurchase = computed(() => {
    const validModality =
      this.modality() === 'PAGO_UNICO'
        ? this.canUseSinglePayment()
        : this.canUseInstallments();
    return (
      !this.submitting() &&
      Boolean(this.selectedClient()) &&
      !this.isClientBlocked() &&
      !this.modalityConflictMessage() &&
      validModality &&
      this.cartItems().length > 0 &&
      this.cartTotal() > 0 &&
      !this.exceedsAvailableCredit()
    );
  });

  private readonly previewTrigger$ = new Subject<void>();

  constructor() {
    effect(() => {
      this.operationalClock.syncVersion();
      if (this.cartItems().length === 0) {
        this.draftPurchaseDateTime.set(this.operationalClock.nowLocalInputValue());
      }
    });

    effect(() => {
      const syncedList = this.offlineQueue.recentlySyncedPurchases();
      const pendingNotice = this.queuedOfflineNotice();
      if (!pendingNotice || syncedList.length === 0) {
        return;
      }
      const match = syncedList.find((entry) => entry.queuedId === pendingNotice.id);
      if (match) {
        this.queuedOfflineNotice.set(null);
        this.syncedOfflineNotice.set(match);
        untracked(() => {
          this.offlineQueue.consumeSyncedNotice(match.queuedId);
          this.refreshClientsAfterPurchase();
        });
      }
    });

    this.previewTrigger$
      .pipe(
        debounceTime(180),
        switchMap(() => {
          const client = this.selectedClient();
          const total = this.cartTotal();
          if (
            !client ||
            total <= 0 ||
            this.modality() !== 'CUOTAS' ||
            !this.canUseInstallments()
          ) {
            this.simulatingPreview.set(false);
            return of(null);
          }

          const purchaseDateTime =
            this.draftPurchaseDateTime() || this.operationalClock.nowLocalInputValue();
          const effectiveGrace = this.applyGracePeriod();

          if (this.connectivity.isOffline()) {
            return of(
              this.computeLocalPreview(
                client,
                total,
                this.installments(),
                purchaseDateTime,
                effectiveGrace,
              ),
            );
          }

          this.simulatingPreview.set(true);
          return this.opsApi
            .simulateInstallments({
              clientId: client.id,
              amount: total,
              installments: this.installments(),
              purchaseDateTime,
              applyGracePeriod: effectiveGrace,
            })
            .pipe(
              catchError(() =>
                of(
                  this.computeLocalPreview(
                    client,
                    total,
                    this.installments(),
                    purchaseDateTime,
                    effectiveGrace,
                  ),
                ),
              ),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        this.simulatingPreview.set(false);
        this.simulationPreview.set(res);
      });
  }

  /**
   * Initializes POS clients, active catalog products, and any incoming queryParams or saved cart draft.
   */
  public ngOnInit(): void {
    this.loadInitialData();
  }

  /**
   * Returns authenticated store commercial name.
   *
   * @returns Store display name.
   */
  public storeName(): string {
    return this.authService.user()?.storeName || 'Mi tienda';
  }

  /**
   * Formats today's operational clock date and time for the POS header.
   *
   * @returns DD/MM/YYYY · HH:mm label.
   */
  public todayLabel(): string {
    return this.operationalClock.todayLabel();
  }

  /**
   * Loads store clients and active products concurrently.
   */
  public loadInitialData(): void {
    this.pageState.set('loading');
    this.pageError.set('');

    forkJoin({
      clients: this.clientsApi.listClients(),
      products: this.catalogApi.listProducts({ includeInactive: false }),
    }).subscribe({
      next: ({ clients, products }) => {
        this.clients.set(clients);
        this.products.set(products);
        this.restoreSelectionFromQueryOrDraft(clients, products);
        this.pageState.set('ready');
      },
      error: (err: unknown) => {
        this.pageError.set(
          extractErrorMessage(err, 'No se pudo cargar clientes y catalogo del punto de venta.'),
        );
        this.pageState.set('error');
      },
    });
  }

  /**
   * Switches active customer, refreshes full condition details, and enforces modality rules.
   *
   * @param clientId Selected client UUID.
   */
  public onClientChange(clientId: string): void {
    this.selectedClientId.set(clientId);
    this.draftPurchaseDateTime.set(this.operationalClock.nowLocalInputValue());
    this.submitError.set(null);
    this.lastPurchase.set(null);
    this.queuedOfflineNotice.set(null);
    this.syncedOfflineNotice.set(null);
    this.fetchClientDetail(clientId);

    const client = this.selectedClient();
    if (client) {
      if (client.maxInstallments < 2) {
        this.modality.set('PAGO_UNICO');
      } else if (this.installments() > client.maxInstallments) {
        this.installments.set(client.maxInstallments);
      }
    }
    this.enforceCartModalityAlignment();
    this.refreshSimulationPreview();
  }

  /**
   * Adds a product to the cart or increments its quantity by 1.
   *
   * @param product Catalog ProductItem to add.
   */
  public addToCart(product: ProductItem): void {
    if (this.isClientBlocked() || product.status === 'AGOTADO' || product.status === 'BAJA') {
      return;
    }
    if (this.cartItems().length === 0 || !this.draftPurchaseDateTime()) {
      this.draftPurchaseDateTime.set(this.operationalClock.nowLocalInputValue());
    }
    this.submitError.set(null);
    this.lastPurchase.set(null);
    this.queuedOfflineNotice.set(null);
    this.syncedOfflineNotice.set(null);
    this.clearQtyDraft(product.id);

    this.cartItems.update((items) => {
      const existing = items.find((line) => line.product.id === product.id);
      if (existing) {
        const nextQty = this.roundQty(existing.quantity + 1);
        return items.map((line) =>
          line.product.id === product.id ? { ...line, quantity: nextQty } : line,
        );
      }
      return [...items, { product, quantity: 1 }];
    });

    this.enforceCartModalityAlignment();
    this.refreshSimulationPreview();
  }

  /**
   * Decrements a cart item's quantity or removes it when quantity reaches 0.
   *
   * @param productId Product UUID to decrement.
   */
  public decrementItem(productId: string): void {
    this.submitError.set(null);
    this.clearQtyDraft(productId);
    this.cartItems.update((items) =>
      items
        .map((line) =>
          line.product.id === productId
            ? { ...line, quantity: this.roundQty(line.quantity - 1) }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
    this.enforceCartModalityAlignment();
    this.refreshSimulationPreview();
  }

  /**
   * Removes a product line completely from the cart.
   *
   * @param productId Product UUID to remove.
   */
  public removeItem(productId: string): void {
    this.submitError.set(null);
    this.clearQtyDraft(productId);
    this.cartItems.update((items) => items.filter((line) => line.product.id !== productId));
    this.enforceCartModalityAlignment();
    this.refreshSimulationPreview();
  }

  /**
   * Determines whether a unit supports fractional quantities such as Kg or Litros.
   *
   * @param unit Unit of measure string.
   * @returns True when weighted/volume fractional entry applies.
   */
  public isFractionalUnit(unit: string): boolean {
    const norm = normalizeText(unit);
    return norm === 'kg' || norm === 'litro' || norm === 'litros' || norm === 'l';
  }

  /**
   * Formats quantity display without noisy trailing zeros.
   *
   * @param quantity Positive numeric quantity.
   * @returns Human-readable numeric string.
   */
  public formatQtyDisplay(quantity: number): string {
    return String(this.roundQty(quantity));
  }

  /**
   * Resolves the string shown inside the fractional/numeric cart quantity input box.
   *
   * @param line Cart line entry.
   * @returns Active typing draft string or formatted line quantity.
   */
  public qtyInputDisplay(line: CartLine): string {
    const draft = this.qtyDrafts()[line.product.id];
    return draft !== undefined ? draft : this.formatQtyDisplay(line.quantity);
  }

  /**
   * Updates cart quantity cleanly while supporting partial decimal entry like '0.500'.
   *
   * @param productId Target product UUID.
   * @param event DOM input event.
   */
  public onCartQtyInput(productId: string, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.qtyDrafts.update((curr) => ({ ...curr, [productId]: raw }));

    const parsed = Number(raw.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 0) {
      const normalized = this.roundQty(parsed);
      this.cartItems.update((items) =>
        items.map((line) =>
          line.product.id === productId ? { ...line, quantity: normalized } : line,
        ),
      );
      this.refreshSimulationPreview();
    }
  }

  /**
   * Reverts incomplete or zero quantity input drafts to the last valid quantity on blur.
   *
   * @param productId Target product UUID.
   * @param event DOM blur event.
   */
  public onCartQtyBlur(productId: string, event: Event): void {
    const input = event.target as HTMLInputElement;
    const parsed = Number(input.value.replace(',', '.'));
    this.clearQtyDraft(productId);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      const line = this.cartItems().find((item) => item.product.id === productId);
      if (line) {
        input.value = this.formatQtyDisplay(line.quantity);
      }
      return;
    }
    const normalized = this.roundQty(parsed);
    this.cartItems.update((items) =>
      items.map((line) =>
        line.product.id === productId ? { ...line, quantity: normalized } : line,
      ),
    );
    input.value = this.formatQtyDisplay(normalized);
    this.refreshSimulationPreview();
  }

  /**
   * Selects financing modality ('PAGO_UNICO' or 'CUOTAS') when permitted by cart and client rules.
   *
   * @param mode Target PaymentModality.
   */
  public selectModality(mode: PaymentModality): void {
    if (mode === 'PAGO_UNICO' && !this.canUseSinglePayment()) {
      return;
    }
    if (mode === 'CUOTAS' && !this.canUseInstallments()) {
      return;
    }
    this.modality.set(mode);
    if (mode === 'CUOTAS') {
      const max = this.selectedClient()?.maxInstallments ?? 3;
      if (this.installments() < 2 || this.installments() > max) {
        this.installments.set(Math.min(3, max));
      }
    }
    this.refreshSimulationPreview();
  }

  /**
   * Updates selected installment count and recalculates simulation preview.
   *
   * @param count New installment count.
   */
  public onInstallmentsChange(count: number): void {
    this.installments.set(Number(count));
    this.refreshSimulationPreview();
  }

  /**
   * Toggles cycle grace capitalization for installment sales and refreshes the live preview.
   *
   * @param enabled Whether grace days up to the cycle payment date apply.
   */
  public onGracePeriodToggle(enabled: boolean): void {
    this.applyGracePeriod.set(Boolean(enabled));
    this.refreshSimulationPreview();
  }

  /**
   * Smoothly scrolls the mobile viewport to the cart panel and focuses its heading.
   */
  public jumpToCart(): void {
    if (typeof document === 'undefined') {
      return;
    }
    const panel = document.getElementById('pos-cart-panel');
    panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const heading = document.getElementById('pos-cart-heading');
    heading?.focus({ preventScroll: true });
  }

  /**
   * Persists the draft cart and navigates to Screen 6 Simulator preloaded with client and cart amount.
   */
  public openSimulatorFromPos(): void {
    this.saveDraftToSession();
    void this.router.navigate(['/store/simulator'], {
      queryParams: {
        clientId: this.selectedClientId() || undefined,
        amount: this.cartTotal() > 0 ? this.cartTotal() : undefined,
        installments: this.installments(),
        applyGracePeriod: this.applyGracePeriod(),
        returnTo: '/store/pos',
      },
    });
  }

  /**
   * Submits the credit purchase to POST /api/store/purchases or queues it safely when offline.
   */
  public submitPurchase(): void {
    if (!this.canSubmitPurchase()) {
      return;
    }
    this.submitting.set(true);
    this.submitError.set(null);
    this.lastPurchase.set(null);
    this.queuedOfflineNotice.set(null);
    this.syncedOfflineNotice.set(null);

    const chosenModality = this.modality();
    const isOnline = this.connectivity.refreshFromNavigator();
    const effectivePurchaseDateTime = isOnline
      ? this.resolveOnlinePurchaseDateTime()
      : this.draftPurchaseDateTime() || this.operationalClock.nowLocalInputValue();
    const payload: CreatePurchaseRequest = {
      clientId: this.selectedClientId(),
      modality: chosenModality,
      installments: chosenModality === 'CUOTAS' ? this.installments() : 1,
      purchaseDateTime: effectivePurchaseDateTime,
      applyGracePeriod: chosenModality === 'CUOTAS' ? this.applyGracePeriod() : true,
      offlineSync: !isOnline,
      items: this.cartItems().map((line) => ({
        productId: line.product.id,
        quantity: line.quantity,
      })),
    };

    if (!isOnline) {
      this.queuePurchaseLocally(payload);
      return;
    }

    this.opsApi.createPurchase(payload).subscribe({
      next: (record) => {
        this.connectivity.reportNetworkState(true);
        this.submitting.set(false);
        this.lastPurchase.set(record);
        this.cartItems.set([]);
        this.qtyDrafts.set({});
        this.simulationPreview.set(null);
        this.draftPurchaseDateTime.set(this.operationalClock.nowLocalInputValue());
        this.clearDraftFromSession();
        this.refreshClientsAfterPurchase();
      },
      error: (err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 0) {
          this.connectivity.reportNetworkState(false);
          this.queuePurchaseLocally({ ...payload, offlineSync: true });
          return;
        }
        this.submitting.set(false);
        this.submitError.set(
          extractErrorMessage(err, 'No se pudo registrar la compra a credito.'),
        );
      },
    });
  }

  /**
   * Cancels the current cart draft and clears pending status alerts.
   */
  public resetSale(): void {
    this.cartItems.set([]);
    this.qtyDrafts.set({});
    this.modality.set('PAGO_UNICO');
    this.applyGracePeriod.set(true);
    this.draftPurchaseDateTime.set(this.operationalClock.nowLocalInputValue());
    this.simulationPreview.set(null);
    this.submitError.set(null);
    this.lastPurchase.set(null);
    this.queuedOfflineNotice.set(null);
    this.syncedOfflineNotice.set(null);
    this.clearDraftFromSession();
  }

  /**
   * Handles empty catalog CTA by clearing filters or navigating to Catalog.
   */
  public handleEmptyProductsAction(): void {
    if (this.productSearch() || this.selectedCategory() !== 'Todos') {
      this.productSearch.set('');
      this.selectedCategory.set('Todos');
    } else {
      void this.router.navigate(['/store/catalog']);
    }
  }

  /**
   * Navigates to the store clients screen when no clients exist yet.
   */
  public goToClients(): void {
    void this.router.navigate(['/store/clients']);
  }

  /**
   * Resolves the product thumbnail image path with local JPEG fallback.
   *
   * @param product Catalog ProductItem.
   * @returns Image URL string.
   */
  public productImage(product: ProductItem): string {
    return resolveProductImageUrl(product.imageUrl, product.code);
  }

  /**
   * Replaces broken image paths safely with default-product.jpg once per element.
   *
   * @param event DOM image error event.
   */
  public onProductImageError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (!img || img.dataset['fallbackApplied']) {
      return;
    }
    img.dataset['fallbackApplied'] = '1';
    img.src = DEFAULT_PRODUCT_IMAGE_URL;
  }

  /**
   * Computes label for the first installment due date shown in the installment selector.
   *
   * @returns DD/MM/YYYY date string.
   */
  public firstInstallmentDateLabel(): string {
    const sim = this.simulationPreview();
    if (sim && sim.schedule.length > 0) {
      const firstInstallment = sim.schedule.find((row) => !row.isGrace);
      if (firstInstallment) {
        return formatDateDDMMYYYY(firstInstallment.dueDate);
      }
    }
    return this.cyclePreview()?.firstInstallmentDateDDMMYYYY ?? '-';
  }

  /**
   * Formats a numeric monetary value using Credi currency formatting.
   *
   * @param amount Monetary amount.
   * @param currency Currency code ('PEN' or 'USD').
   * @returns Formatted string such as 'S/ 71.70'.
   */
  public formatMoney(amount: number, currency: CurrencyCode = 'PEN'): string {
    return formatCurrency(amount, currency);
  }

  /**
   * Formats a decimal rate as a 2-decimal percentage string.
   *
   * @param decimalRate Decimal fraction rate.
   * @returns Percentage string.
   */
  public formatRate(decimalRate: number): string {
    return formatRatePercent(decimalRate, 2);
  }

  /**
   * Formats a decimal rate with explicit precision (e.g. 7 decimals for TEM/TCEA auditability).
   *
   * @param decimalRate Decimal fraction rate.
   * @param decimals Number of decimal digits.
   * @returns Formatted percentage string.
   */
  public formatRateDecimals(decimalRate: number, decimals: number): string {
    return formatRatePercent(decimalRate, decimals);
  }

  /**
   * Resolves the grace period end date formatted as DD/MM/YYYY for the POS audit summary.
   *
   * @param sim Active installment simulation output.
   * @returns Peruvian date label or 'Sin gracia'.
   */
  public graceEndDateLabel(sim: InstallmentSimulationResponse): string {
    if (sim.graceDays <= 0) {
      return 'Sin gracia';
    }
    const graceRow = sim.schedule.find((row) => row.isGrace);
    if (graceRow) {
      return formatDateDDMMYYYY(graceRow.dueDate);
    }
    return this.cyclePreview()?.paymentDateDDMMYYYY ?? '-';
  }

  /**
   * Resolves the TCEA (no extra fees or insurance in Credi): uses the backend value when present,
   * otherwise solves the dated cash-flow IRR (base 360, real days) from the cart total and schedule.
   *
   * @param sim Active installment simulation output.
   * @returns Annual effective rate as decimal fraction.
   */
  public effectiveTceaDecimal(sim: InstallmentSimulationResponse): number {
    if (typeof sim.tcea === 'number' && Number.isFinite(sim.tcea) && sim.tcea >= 0) {
      return sim.tcea;
    }
    const purchaseDate = (
      this.draftPurchaseDateTime() || this.operationalClock.nowLocalInputValue()
    ).slice(0, 10);
    return calculateCashFlowTcea(this.cartTotal(), purchaseDate, sim.schedule);
  }

  /**
   * Extracts non-grace installment schedule rows for the POS audit summary.
   *
   * @param sim Active installment simulation output.
   * @returns Array of InstallmentScheduleItem excluding grace row.
   */
  public installmentRows(sim: InstallmentSimulationResponse): InstallmentScheduleItem[] {
    return sim.schedule.filter((row) => !row.isGrace);
  }

  /**
   * Returns the formatted purchase date (DD/MM/YYYY) used for the single-payment audit panel.
   *
   * @returns Peruvian purchase date string.
   */
  public singlePurchaseDateLabel(): string {
    return formatDateDDMMYYYY(
      this.draftPurchaseDateTime() || this.operationalClock.nowLocalInputValue(),
    );
  }

  /**
   * Formats an ISO date string into DD/MM/YYYY.
   *
   * @param isoDate ISO date string.
   * @returns Peruvian date string.
   */
  public formatDate(isoDate: string): string {
    return formatDateDDMMYYYY(isoDate);
  }

  /**
   * Formats installment preview text highlighting adjusted final installments when applicable.
   *
   * @param sim Live installment simulation response.
   * @returns Formatted installment summary label.
   */
  public formatInstallmentPreview(sim: InstallmentSimulationResponse): string {
    const nonGrace = sim.schedule.filter((row) => !row.isGrace);
    const lastPayment = nonGrace.length > 0 ? nonGrace[nonGrace.length - 1].payment : null;
    return formatInstallmentPlanLabel(
      this.installments(),
      sim.constantInstallment,
      lastPayment,
      this.currentCurrency(),
    );
  }

  /**
   * Zero-pads day numbers to two digits.
   *
   * @param day Day integer 1..30.
   * @returns Two-digit string.
   */
  public padDay(day: number): string {
    return String(day).padStart(2, '0');
  }

  private resolveOnlinePurchaseDateTime(): string {
    const now = this.operationalClock.nowLocalInputValue();
    this.draftPurchaseDateTime.set(now);
    return now;
  }

  private queuePurchaseLocally(payload: CreatePurchaseRequest): void {
    const user = this.authService.user();
    const client = this.selectedClient();
    const queued = this.offlineQueue.enqueuePurchase({
      userId: user?.id ?? 'anon',
      storeId: user?.storeId ?? 'store',
      clientName: client?.fullName ?? 'Cliente',
      totalAmount: this.cartTotal(),
      currency: this.currentCurrency(),
      payload,
    });
    this.submitting.set(false);
    this.queuedOfflineNotice.set(queued);
    this.cartItems.set([]);
    this.qtyDrafts.set({});
    this.simulationPreview.set(null);
    this.clearDraftFromSession();
  }

  private enforceCartModalityAlignment(): void {
    if (this.nonInstallmentItem() && this.modality() === 'CUOTAS') {
      this.modality.set('PAGO_UNICO');
    } else if (this.singlePayDisallowedItem() && this.canUseInstallments()) {
      this.modality.set('CUOTAS');
      const max = this.selectedClient()?.maxInstallments ?? 3;
      if (this.installments() < 2 || this.installments() > max) {
        this.installments.set(Math.min(3, max));
      }
    }
  }

  private computeLocalPreview(
    client: ClientSummary,
    amount: number,
    installmentCount: number,
    purchaseDateTime: string,
    applyGrace: boolean,
  ): InstallmentSimulationResponse {
    const detail = this.selectedClientDetail();
    const cond = detail && detail.id === client.id ? detail.creditCondition : null;
    return simulateOfflineFinancialPlan({
      amount,
      installments: installmentCount,
      currency: client.currency,
      purchaseDateTime,
      applyGracePeriod: applyGrace,
      cutoffDay: cond?.cutoffDay ?? client.cutoffDay,
      cutoffTime: cond?.cutoffTime ?? '23:59:00',
      paymentDay: cond?.paymentDay ?? client.paymentDay,
      rateType: cond?.compRateType ?? 'EFECTIVA',
      ratePeriod: cond?.compRatePeriod ?? 'ANUAL',
      rateDecimal: cond?.compRateDecimal ?? client.compAnnualEffectiveRateDecimal,
      capDays: cond?.compCapDays ?? null,
    });
  }

  private clearQtyDraft(productId: string): void {
    this.qtyDrafts.update((curr) => {
      if (!(productId in curr)) {
        return curr;
      }
      const next = { ...curr };
      delete next[productId];
      return next;
    });
  }

  private roundQty(qty: number): number {
    return Math.round(Math.max(0, qty) * 1000) / 1000;
  }

  private restoreSelectionFromQueryOrDraft(
    clients: ClientSummary[],
    products: ProductItem[],
  ): void {
    const qp = this.route.snapshot.queryParamMap;
    const qpClientId = qp.get('clientId');
    const qpModality = qp.get('modality');
    const qpInstallments = Number(qp.get('installments'));
    const qpGrace = qp.get('applyGracePeriod');
    if (qpGrace === 'false') {
      this.applyGracePeriod.set(false);
    } else if (qpGrace === 'true') {
      this.applyGracePeriod.set(true);
    }
    this.draftPurchaseDateTime.set(this.operationalClock.nowLocalInputValue());

    const draft = this.readDraftFromSession();
    const targetClientId =
      (qpClientId && clients.some((c) => c.id === qpClientId) ? qpClientId : null) ??
      (draft && clients.some((c) => c.id === draft.clientId) ? draft.clientId : null) ??
      clients.find((c) => c.status === 'ACTIVO')?.id ??
      clients[0]?.id ??
      '';

    this.selectedClientId.set(targetClientId);
    if (targetClientId) {
      this.fetchClientDetail(targetClientId);
    }

    if (draft && draft.items.length > 0) {
      const restored: CartLine[] = [];
      for (const entry of draft.items) {
        const match = products.find((p) => p.id === entry.productId && p.status === 'ACTIVO');
        if (match && entry.quantity > 0) {
          restored.push({ product: match, quantity: entry.quantity });
        }
      }
      this.cartItems.set(restored);
    }

    const client = this.selectedClient();
    const maxInst = Math.max(2, client?.maxInstallments ?? 3);

    if (qpModality === 'CUOTAS' && this.canUseInstallments()) {
      this.modality.set('CUOTAS');
    } else if (draft?.modality === 'CUOTAS' && this.canUseInstallments()) {
      this.modality.set('CUOTAS');
    } else {
      this.enforceCartModalityAlignment();
    }

    if (Number.isFinite(qpInstallments) && qpInstallments >= 2) {
      this.installments.set(Math.min(maxInst, qpInstallments));
    } else if (draft && draft.installments >= 2) {
      this.installments.set(Math.min(maxInst, draft.installments));
    } else {
      this.installments.set(Math.min(3, maxInst));
    }

    this.refreshSimulationPreview();
  }

  private fetchClientDetail(clientId: string): void {
    if (!clientId) {
      this.selectedClientDetail.set(null);
      return;
    }
    this.clientsApi.getClient(clientId).subscribe({
      next: (detail) => this.selectedClientDetail.set(detail),
      error: () => {
        /* Fallback to summary cutoffDay/paymentDay if detail request fails temporarily. */
      },
    });
  }

  private refreshClientsAfterPurchase(): void {
    this.clientsApi.listClients().subscribe({
      next: (items) => {
        this.clients.set(items);
        if (this.selectedClientId()) {
          this.fetchClientDetail(this.selectedClientId());
        }
      },
      error: () => {
        /* Keep existing client list if background refresh fails. */
      },
    });
  }

  private refreshSimulationPreview(): void {
    if (this.modality() === 'CUOTAS' && this.cartTotal() > 0 && this.canUseInstallments()) {
      this.previewTrigger$.next();
    } else {
      this.simulationPreview.set(null);
      this.simulatingPreview.set(false);
    }
  }

  private saveDraftToSession(): void {
    try {
      const snapshot: PosDraftSnapshot = {
        clientId: this.selectedClientId(),
        modality: this.modality(),
        installments: this.installments(),
        items: this.cartItems().map((line) => ({
          productId: line.product.id,
          quantity: line.quantity,
        })),
      };
      sessionStorage.setItem(POS_DRAFT_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      /* Ignore sessionStorage quota issues. */
    }
  }

  private readDraftFromSession(): PosDraftSnapshot | null {
    try {
      const raw = sessionStorage.getItem(POS_DRAFT_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as PosDraftSnapshot) : null;
    } catch {
      return null;
    }
  }

  private clearDraftFromSession(): void {
    try {
      sessionStorage.removeItem(POS_DRAFT_STORAGE_KEY);
    } catch {
      /* Ignore storage errors. */
    }
  }
}
