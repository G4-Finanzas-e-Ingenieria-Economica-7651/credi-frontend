import { Component, DestroyRef, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  map,
  of,
  switchMap,
} from 'rxjs';
import { StoreCatalogApiService } from '../../../core/api/store-catalog-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { OperationalClockService } from '../../../core/clock/operational-clock.service';
import {
  ProductItem,
  ProductStatus,
  SaveProductRequest,
  StockImageSuggestion,
} from '../../../core/models/domain.models';
import { OfflineConnectivityService } from '../../../core/offline/offline-connectivity.service';
import {
  DEFAULT_PRODUCT_IMAGE_URL,
  extractErrorMessage,
  formatCurrency,
  resolveProductImageUrl,
} from '../../../core/utils/format.util';
import {
  productCodeValidator,
  trimmedNonBlankValidator,
} from '../../../core/validators/credi-validators';
import { FieldHelpComponent } from '../../../shared/components/field-help/field-help.component';
import { OutlineIconComponent } from '../../../shared/components/outline-icon/outline-icon.component';
import { ShellLayoutComponent } from '../../../shared/components/shell-layout/shell-layout.component';
import { UiStateComponent } from '../../../shared/components/ui-state/ui-state.component';
import { shouldShowControlError } from '../../../shared/utils/form-validation.util';

const UNITS = ['Bolsa', 'Botella', 'Lata', 'Unidad', 'Kg', 'Litro', 'Paquete', 'Servicio'];
const BASE_CATEGORIES = ['Abarrotes', 'Lácteos', 'Bebidas', 'Limpieza', 'Panadería', 'Otros'];
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const CATALOG_PAGE_SIZE = 8;

export type CatalogStatusFilter = 'ACTIVO' | 'AGOTADO' | 'BAJA' | 'TODOS';

/**
 * Screen 4: Store Product and Service Catalog matching Figure 4, stock photo picker, and Table 24 help.
 */
@Component({
  selector: 'app-catalog-page',
  standalone: true,
  imports: [
    FormsModule,
    ReactiveFormsModule,
    OutlineIconComponent,
    ShellLayoutComponent,
    FieldHelpComponent,
    UiStateComponent,
  ],
  template: `
    <app-shell-layout pageTitle="Catalogo" [contextSubtitle]="storeName()">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <p class="text-xs font-medium text-slate tabular-nums">
            {{ storeName() }} · {{ todayLabel() }}
          </p>
          <h1 class="text-2xl font-extrabold text-ink tracking-tight">Catalogo</h1>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          @if (operationalClock.isFixedClock()) {
            <span
              data-testid="catalog-fixed-clock-badge"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border bg-white text-xs font-semibold text-slate tabular-nums"
            >
              <app-outline-icon name="clock" [size]="14"></app-outline-icon>
              <span>Fecha operativa: {{ operationalClock.operationalDateLabel() }}</span>
            </span>
          }
          <span
            data-testid="catalog-online-badge"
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

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- Left Master List: Search + Cards + No-Stock/No-IGV Note -->
        <section class="lg:col-span-7 space-y-4 min-w-0">
          <div class="space-y-3">
            <search aria-label="Buscar productos en catalogo">
              <div class="credi-input-group">
                <span class="credi-input-group-addon">
                  <app-outline-icon name="search" [size]="18"></app-outline-icon>
                </span>
                <input
                  type="search"
                  [ngModel]="searchTerm()"
                  (ngModelChange)="onSearchChange($event)"
                  placeholder="Buscar por codigo, nombre o marca"
                  aria-label="Buscar producto por codigo, nombre o marca"
                  autocorrect="off"
                  autocapitalize="none"
                  spellcheck="false"
                  data-testid="catalog-search-input"
                  class="credi-input-group-control"
                />
              </div>
            </search>

            <!-- Status Filter Chips -->
            <div
              class="flex flex-wrap items-center gap-1.5"
              role="tablist"
              aria-label="Filtrar por estado"
              data-testid="catalog-status-filters"
            >
              @for (tab of statusFilterOptions(); track tab.value) {
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="statusFilter() === tab.value"
                  (click)="selectStatusFilter(tab.value)"
                  [attr.data-testid]="'catalog-status-' + tab.value"
                  class="min-h-[44px] px-3.5 rounded-full text-xs font-semibold border transition-colors tabular-nums"
                  [class.bg-emerald]="statusFilter() === tab.value"
                  [class.text-white]="statusFilter() === tab.value"
                  [class.border-emerald]="statusFilter() === tab.value"
                  [class.bg-white]="statusFilter() !== tab.value"
                  [class.text-slate]="statusFilter() !== tab.value"
                  [class.border-border]="statusFilter() !== tab.value"
                >
                  {{ tab.label }} ({{ tab.count }})
                </button>
              }
            </div>

            <div class="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filtrar por categoria">
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="selectedCategory() === 'Todos'"
                (click)="selectCategory('Todos')"
                data-testid="catalog-cat-Todos"
                class="min-h-[44px] px-3.5 rounded-full text-xs font-semibold border transition-colors"
                [class.bg-emerald]="selectedCategory() === 'Todos'"
                [class.text-white]="selectedCategory() === 'Todos'"
                [class.border-emerald]="selectedCategory() === 'Todos'"
                [class.bg-white]="selectedCategory() !== 'Todos'"
                [class.text-slate]="selectedCategory() !== 'Todos'"
                [class.border-border]="selectedCategory() !== 'Todos'"
              >
                Todos
              </button>
              @for (cat of categoryChips(); track cat) {
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="selectedCategory() === cat"
                  (click)="selectCategory(cat)"
                  [attr.data-testid]="'catalog-cat-' + cat"
                  class="min-h-[44px] px-3.5 rounded-full text-xs font-semibold border transition-colors"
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
          </div>

          @if (actionError()) {
            <div
              role="alert"
              data-testid="catalog-action-error"
              class="rounded-[10px] border border-danger-border bg-danger-bg p-3 text-xs font-medium text-danger"
            >
              {{ actionError() }}
            </div>
          }

          @if (listState() === 'loading') {
            <app-ui-state mode="loading" title="Cargando catalogo..." testIdPrefix="catalog-list" />
          } @else if (listState() === 'error') {
            <app-ui-state
              mode="error"
              title="No se pudo cargar el catalogo"
              [message]="listError()"
              testIdPrefix="catalog-list"
              (action)="loadProducts()"
            />
          } @else if (filteredProducts().length === 0) {
            <app-ui-state
              mode="empty"
              title="No hay productos para mostrar"
              message="No se encontraron productos con el filtro actual. Prueba otro estado, categoria o agrega un producto nuevo."
              actionLabel="Mostrar todo"
              testIdPrefix="catalog-list"
              (action)="clearFilters()"
            />
          } @else {
            <div class="credi-product-list" data-testid="catalog-list">
              @for (product of paginatedProducts(); track product.id) {
                <article
                  [attr.data-testid]="'catalog-card-' + product.code"
                  class="credi-card p-4 space-y-3"
                  [class.opacity-80]="product.status === 'BAJA'"
                >
                  <div class="credi-product-card-layout items-start">
                    <img
                      [src]="productImage(product)"
                      [alt]="product.description"
                      width="56"
                      height="56"
                      decoding="async"
                      [attr.loading]="$index >= 4 ? 'lazy' : null"
                      (error)="onProductImageError($event)"
                      class="w-14 h-14 aspect-square rounded-[10px] border border-border object-cover shrink-0 bg-paper"
                    />
                    <div class="flex-1 min-w-0">
                      <div class="flex items-start justify-between gap-2">
                        <h2 class="text-sm sm:text-base font-bold text-ink leading-snug break-words">
                          {{ product.description }}
                        </h2>
                        <span
                          [attr.data-testid]="'catalog-status-badge-' + product.code"
                          class="shrink-0 px-2.5 py-0.5 rounded-[6px] text-xs font-semibold"
                          [class.bg-emerald-soft]="product.status === 'ACTIVO'"
                          [class.text-emerald]="product.status === 'ACTIVO'"
                          [class.bg-amber-50]="product.status === 'AGOTADO'"
                          [class.text-amber-800]="product.status === 'AGOTADO'"
                          [class.border]="product.status === 'AGOTADO'"
                          [class.border-amber-200]="product.status === 'AGOTADO'"
                          [class.bg-gray-100]="product.status === 'BAJA'"
                          [class.text-slate]="product.status === 'BAJA'"
                        >
                          {{ statusBadgeLabel(product.status) }}
                        </span>
                      </div>
                      <p class="text-xs text-slate mt-0.5 truncate">
                        <span class="tabular-nums font-medium">{{ product.code }}</span> · {{ product.unitOfMeasure }}
                        @if (product.provider || product.brand) {
                          · {{ product.provider || product.brand }}
                        }
                      </p>
                      <div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <p class="text-ink tabular-nums">
                          Contado <span class="font-bold">{{ formatMoney(product.cashPrice) }}</span>
                          · Credito <span class="font-bold">{{ formatMoney(product.creditPrice) }}</span>
                        </p>
                        <span
                          class="font-semibold"
                          [class.text-emerald]="product.allowsInstallments"
                          [class.text-slate]="!product.allowsInstallments"
                        >
                          {{ modalityLabel(product) }}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div class="pt-2 border-t border-border flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      (click)="editProduct(product)"
                      [attr.data-testid]="'catalog-edit-btn-' + product.code"
                      class="credi-btn-secondary text-xs"
                    >
                      <app-outline-icon name="edit" [size]="14"></app-outline-icon>
                      <span>Editar</span>
                    </button>
                    @if (product.status === 'ACTIVO') {
                      <button
                        type="button"
                        (click)="setProductStatus(product, 'AGOTADO')"
                        [disabled]="togglingId() === product.id"
                        [attr.data-testid]="'catalog-mark-agotado-btn-' + product.code"
                        class="credi-btn-secondary text-xs text-amber-800 border-amber-300 hover:bg-amber-50"
                      >
                        Marcar agotado
                      </button>
                      <button
                        type="button"
                        (click)="setProductStatus(product, 'BAJA')"
                        [disabled]="togglingId() === product.id"
                        [attr.data-testid]="'catalog-toggle-status-btn-' + product.code"
                        class="credi-btn-secondary text-xs"
                      >
                        Dar de baja
                      </button>
                    } @else if (product.status === 'AGOTADO') {
                      <button
                        type="button"
                        (click)="setProductStatus(product, 'ACTIVO')"
                        [disabled]="togglingId() === product.id"
                        [attr.data-testid]="'catalog-restock-btn-' + product.code"
                        class="credi-btn-secondary text-xs text-emerald border-emerald/40 hover:bg-emerald-soft"
                      >
                        Reponer stock
                      </button>
                      <button
                        type="button"
                        (click)="setProductStatus(product, 'BAJA')"
                        [disabled]="togglingId() === product.id"
                        [attr.data-testid]="'catalog-toggle-status-btn-' + product.code"
                        class="credi-btn-secondary text-xs"
                      >
                        Dar de baja
                      </button>
                    } @else {
                      <button
                        type="button"
                        (click)="setProductStatus(product, 'ACTIVO')"
                        [disabled]="togglingId() === product.id"
                        [attr.data-testid]="'catalog-toggle-status-btn-' + product.code"
                        class="credi-btn-secondary text-xs text-emerald"
                      >
                        Reactivar
                      </button>
                    }
                  </div>
                </article>
              }
            </div>

            <div
              data-testid="catalog-pagination"
              class="flex flex-wrap items-center justify-between gap-3 pt-1"
            >
              <button
                type="button"
                (click)="goToPreviousPage()"
                [disabled]="safeCurrentPage() <= 1"
                data-testid="catalog-page-prev"
                class="credi-btn-secondary text-xs"
              >
                Anterior
              </button>
              <span
                data-testid="catalog-page-indicator"
                class="text-xs font-semibold text-slate tabular-nums"
              >
                Pagina {{ safeCurrentPage() }} de {{ totalPages() }}
              </span>
              <button
                type="button"
                (click)="goToNextPage()"
                [disabled]="safeCurrentPage() >= totalPages()"
                data-testid="catalog-page-next"
                class="credi-btn-secondary text-xs"
              >
                Siguiente
              </button>
            </div>
          }

          <p class="text-xs text-muted leading-relaxed" data-testid="catalog-scope-note">
            No se controla stock ni impuestos (fuera del alcance del enunciado).
          </p>
        </section>

        <!-- Right Form Column: Alta / Edicion de producto o servicio -->
        <section class="lg:col-span-5 credi-card p-5 space-y-4 min-w-0">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 class="text-lg font-extrabold text-ink">
                {{ editingProductId() ? 'Editar producto o servicio' : 'Alta de producto o servicio' }}
              </h2>
              <p class="text-xs text-slate mt-0.5">Los campos con * son obligatorios.</p>
            </div>
            @if (editingProductId()) {
              <button
                type="button"
                (click)="cancelEdit()"
                data-testid="catalog-cancel-edit-btn"
                class="credi-btn-secondary text-xs"
              >
                <app-outline-icon name="close" [size]="14"></app-outline-icon>
                <span>Cancelar</span>
              </button>
            }
          </div>

          @if (formSuccess()) {
            <div
              data-testid="catalog-form-success"
              class="rounded-[10px] border border-emerald-ring bg-emerald-soft p-3 flex items-center gap-2 text-xs font-semibold text-emerald"
            >
              <app-outline-icon name="done" [size]="17"></app-outline-icon>
              <span>{{ formSuccess() }}</span>
            </div>
          }

          @if (formError()) {
            <div
              role="alert"
              data-testid="catalog-form-error"
              class="rounded-[10px] border border-danger-border bg-danger-bg p-3 flex items-start gap-2 text-xs font-medium text-danger"
            >
              <app-outline-icon name="warning" [size]="16" class="shrink-0 mt-0.5"></app-outline-icon>
              <span>{{ formError() }}</span>
            </div>
          }

          <form [formGroup]="productForm" (ngSubmit)="submitProduct()" class="space-y-3.5" novalidate>
            <!-- Codigo & Unidad -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div class="min-h-[28px] flex items-center justify-between mb-1">
                  <label for="prod-code" class="text-sm font-semibold text-ink">
                    Codigo <span class="text-danger">*</span>
                  </label>
                  <app-field-help
                    title="Codigo"
                    description="Identificador corto unico del producto en el catalogo (ejemplo ABA-014)."
                    fieldKey="catalog-code"
                  />
                </div>
                <input
                  id="prod-code"
                  type="text"
                  maxlength="30"
                  required
                  formControlName="code"
                  autocorrect="off"
                  autocapitalize="characters"
                  spellcheck="false"
                  placeholder="ABA-014"
                  data-testid="catalog-code-input"
                  [attr.aria-invalid]="showFieldError('code') ? 'true' : 'false'"
                  [attr.aria-describedby]="showFieldError('code') ? 'prod-code-error' : null"
                  class="credi-input uppercase tabular-nums"
                  [class.border-danger]="showFieldError('code')"
                />
                @if (showFieldError('code')) {
                  <p id="prod-code-error" class="text-xs text-danger mt-1" data-testid="catalog-code-error">
                    {{ codeErrorMessage() }}
                  </p>
                } @else {
                  <p class="text-xs text-muted mt-1">Unico en el catalogo.</p>
                }
              </div>

              <div>
                <div class="min-h-[28px] flex items-center justify-between mb-1">
                  <label for="prod-unit" class="text-sm font-semibold text-ink">
                    Unidad <span class="text-danger">*</span>
                  </label>
                  <app-field-help
                    title="Unidad de medida"
                    description="Unidad de venta en tienda: Bolsa, Botella, Lata, Unidad, Kg, Litro o Servicio."
                    fieldKey="catalog-unit"
                  />
                </div>
                <select
                  id="prod-unit"
                  formControlName="unitOfMeasure"
                  data-testid="catalog-unit-select"
                  class="credi-input"
                >
                  @for (unit of units; track unit) {
                    <option [value]="unit">{{ unit }}</option>
                  }
                </select>
                <p class="text-xs text-muted mt-1">Como se vende.</p>
              </div>
            </div>

            <!-- Descripcion -->
            <div>
              <div class="min-h-[28px] flex items-center justify-between mb-1">
                <label for="prod-desc" class="text-sm font-semibold text-ink">
                  Descripcion <span class="text-danger">*</span>
                </label>
                <app-field-help
                  title="Descripcion"
                  description="Nombre completo con presentacion, por ejemplo Fideos tallarin 500 g. Sugiere fotos reales de stock automaticamente."
                  fieldKey="catalog-description"
                />
              </div>
              <input
                id="prod-desc"
                type="text"
                maxlength="200"
                required
                formControlName="description"
                placeholder="Fideos tallarin 500 g"
                data-testid="catalog-description-input"
                [attr.aria-invalid]="showFieldError('description') ? 'true' : 'false'"
                [attr.aria-describedby]="showFieldError('description') ? 'prod-desc-error' : null"
                class="credi-input"
                [class.border-danger]="showFieldError('description')"
              />
              @if (showFieldError('description')) {
                <p id="prod-desc-error" class="text-xs text-danger mt-1" data-testid="catalog-description-error">
                  Error: ingresa la descripcion del producto o servicio.
                </p>
              } @else {
                <p class="text-xs text-muted mt-1">Max. 200 caracteres.</p>
              }
            </div>

            <!-- Categoria & Marca -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div class="min-h-[28px] flex items-center justify-between mb-1">
                  <label for="prod-category" class="text-sm font-semibold text-ink">
                    Categoria <span class="text-danger">*</span>
                  </label>
                </div>
                <select
                  id="prod-category"
                  formControlName="category"
                  data-testid="catalog-category-select"
                  class="credi-input"
                >
                  @for (cat of formCategories(); track cat) {
                    <option [value]="cat">{{ cat }}</option>
                  }
                </select>
              </div>

              <div>
                <div class="min-h-[28px] flex items-center justify-between mb-1">
                  <label for="prod-brand" class="text-sm font-semibold text-ink">
                    Marca <span class="text-danger">*</span>
                  </label>
                  <app-field-help
                    title="Marca"
                    description="Marca comercial del producto."
                    fieldKey="catalog-brand"
                  />
                </div>
                <input
                  id="prod-brand"
                  type="text"
                  maxlength="100"
                  required
                  formControlName="brand"
                  placeholder="Marca"
                  data-testid="catalog-brand-input"
                  [attr.aria-invalid]="showFieldError('brand') ? 'true' : 'false'"
                  [attr.aria-describedby]="showFieldError('brand') ? 'prod-brand-error' : null"
                  class="credi-input"
                  [class.border-danger]="showFieldError('brand')"
                />
                @if (showFieldError('brand')) {
                  <p id="prod-brand-error" class="text-xs text-danger mt-1" data-testid="catalog-brand-error">
                    Error: ingresa la marca del producto.
                  </p>
                } @else {
                  <p class="text-xs text-muted mt-1">Texto libre.</p>
                }
              </div>
            </div>

            <!-- Proveedor -->
            <div>
              <div class="min-h-[28px] flex items-center justify-between mb-1">
                <label for="prod-provider" class="text-sm font-semibold text-ink">Proveedor</label>
                <app-field-help
                  title="Proveedor"
                  description="Opcional. A quien le compras el producto."
                  fieldKey="catalog-provider"
                />
              </div>
              <input
                id="prod-provider"
                type="text"
                maxlength="150"
                formControlName="provider"
                placeholder="Opcional"
                data-testid="catalog-provider-input"
                class="credi-input"
              />
              <p class="text-xs text-muted mt-1">Si aplica.</p>
            </div>

            <!-- Contado & Credito -->
            <div class="grid grid-cols-2 gap-3">
              <div>
                <div class="min-h-[28px] flex items-center justify-between mb-1">
                  <label for="prod-cash" class="text-sm font-semibold text-ink">
                    Contado <span class="text-danger">*</span>
                  </label>
                  <app-field-help
                    title="Precio al contado"
                    description="Precio si se paga en el momento. Mayor a 0.00."
                    fieldKey="catalog-cash"
                  />
                </div>
                <input
                  id="prod-cash"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  inputmode="decimal"
                  formControlName="cashPrice"
                  placeholder="0.00"
                  data-testid="catalog-cash-input"
                  [attr.aria-invalid]="showFieldError('cashPrice') ? 'true' : 'false'"
                  [attr.aria-describedby]="showFieldError('cashPrice') ? 'prod-cash-error' : null"
                  class="credi-input tabular-nums"
                  [class.border-danger]="showFieldError('cashPrice')"
                />
                @if (showFieldError('cashPrice')) {
                  <p id="prod-cash-error" class="text-xs text-danger mt-1">Mayor a 0.00.</p>
                } @else {
                  <p class="text-xs text-muted mt-1">Mayor a 0.00.</p>
                }
              </div>

              <div>
                <div class="min-h-[28px] flex items-center justify-between mb-1">
                  <label for="prod-credit" class="text-sm font-semibold text-ink">
                    Credito <span class="text-danger">*</span>
                  </label>
                  <app-field-help
                    title="Precio de lista (credito)"
                    description="Precio en ventas al credito. Debe ser mayor o igual al precio al contado."
                    fieldKey="catalog-credit"
                  />
                </div>
                <input
                  id="prod-credit"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  inputmode="decimal"
                  formControlName="creditPrice"
                  placeholder="0.00"
                  data-testid="catalog-credit-input"
                  [attr.aria-invalid]="showFieldError('creditPrice') ? 'true' : 'false'"
                  [attr.aria-describedby]="showFieldError('creditPrice') ? 'prod-credit-error' : null"
                  class="credi-input tabular-nums"
                  [class.border-danger]="showFieldError('creditPrice')"
                />
                @if (showFieldError('creditPrice')) {
                  <p id="prod-credit-error" class="text-xs text-danger mt-1">Mayor a 0.00.</p>
                } @else {
                  <p class="text-xs text-muted mt-1">&gt;= precio contado.</p>
                }
              </div>
            </div>

            <!-- Modalidad permitida -->
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <span class="text-sm font-semibold text-ink">
                  Modalidad permitida <span class="text-danger">*</span>
                </span>
                <app-field-help
                  title="Modalidad permitida"
                  description="Marca si el producto admite pago unico a fin de mes, pago en cuotas o ambos."
                  fieldKey="catalog-modality"
                />
              </div>
              <div class="space-y-1.5">
                <label
                  for="prod-single-pay"
                  class="flex items-center gap-2.5 min-h-[44px] text-sm text-ink cursor-pointer select-none"
                >
                  <input
                    id="prod-single-pay"
                    type="checkbox"
                    formControlName="allowsSinglePayment"
                    data-testid="catalog-single-pay-checkbox"
                    class="w-4 h-4 rounded border-gray-300 text-emerald focus:ring-emerald"
                  />
                  <span>Pago unico a fin de mes</span>
                </label>
                <label
                  for="prod-installments"
                  class="flex items-center gap-2.5 min-h-[44px] text-sm text-ink cursor-pointer select-none"
                >
                  <input
                    id="prod-installments"
                    type="checkbox"
                    formControlName="allowsInstallments"
                    data-testid="catalog-installments-checkbox"
                    class="w-4 h-4 rounded border-gray-300 text-emerald focus:ring-emerald"
                  />
                  <span>En cuotas (meses)</span>
                </label>
              </div>
            </div>

            <!-- Stock Photo Picker + Upload -->
            <div class="space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <label for="prod-image" class="text-sm font-semibold text-ink">Imagen del producto</label>
                <app-field-help
                  title="Imagen"
                  description="Selecciona una foto sugerida segun el nombre o sube tu propio JPG/PNG de hasta 2 MB."
                  fieldKey="catalog-image"
                />
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  (click)="searchStockPhotos()"
                  [disabled]="searchingStock()"
                  data-testid="catalog-stock-search-btn"
                  class="credi-btn-secondary text-xs text-emerald border-emerald/35 hover:bg-emerald-soft"
                >
                  <app-outline-icon name="image" [size]="15"></app-outline-icon>
                  <span>{{ searchingStock() ? 'Buscando fotos...' : 'Buscar foto de stock' }}</span>
                </button>
                @if (selectedStockImageUrl()) {
                  <span class="text-[11px] font-semibold text-emerald">
                    Foto de stock seleccionada
                  </span>
                }
              </div>

              @if (stockSuggestions().length > 0) {
                <div
                  data-testid="catalog-stock-results"
                  class="grid grid-cols-2 sm:grid-cols-3 gap-2"
                >
                  @for (opt of stockSuggestions(); track opt.id; let idx = $index) {
                    <button
                      type="button"
                      (click)="selectStockImage(opt)"
                      [attr.data-testid]="'catalog-stock-option-' + idx"
                      [attr.aria-pressed]="selectedStockImageUrl() === opt.imageUrl"
                      class="flex flex-col items-center gap-1.5 p-2 rounded-[10px] border text-center transition-colors"
                      [class.border-emerald]="selectedStockImageUrl() === opt.imageUrl"
                      [class.bg-emerald-soft]="selectedStockImageUrl() === opt.imageUrl"
                      [class.border-border]="selectedStockImageUrl() !== opt.imageUrl"
                      [class.bg-white]="selectedStockImageUrl() !== opt.imageUrl"
                    >
                      <img
                        [src]="opt.imageUrl"
                        [alt]="opt.label"
                        width="48"
                        height="48"
                        decoding="async"
                        (error)="onProductImageError($event)"
                        class="w-12 h-12 aspect-square rounded-[8px] object-cover border border-border bg-paper"
                      />
                      <span class="text-[11px] font-semibold text-ink leading-tight line-clamp-2">
                        {{ opt.label }}
                      </span>
                    </button>
                  }
                </div>
              }

              <label
                for="prod-image"
                class="flex flex-col items-center justify-center gap-2 min-h-[96px] p-4 rounded-[10px] border border-dashed border-gray-300 bg-paper hover:border-emerald cursor-pointer text-center transition-colors"
              >
                @if (imagePreviewUrl()) {
                  <img
                    [src]="imagePreviewUrl()!"
                    alt="Vista previa de imagen del producto"
                    width="64"
                    height="64"
                    decoding="async"
                    (error)="onProductImageError($event)"
                    data-testid="catalog-image-preview"
                    class="w-16 h-16 aspect-square rounded-[8px] object-cover border border-border"
                  />
                  <span class="text-xs font-semibold text-emerald">
                    {{ selectedFile()?.name || 'Imagen lista · Toca para subir archivo propio' }}
                  </span>
                } @else {
                  <app-outline-icon name="image" [size]="20" class="text-muted"></app-outline-icon>
                  <span class="text-xs font-medium text-slate">Toca para tomar o subir una foto propia</span>
                }
                <input
                  id="prod-image"
                  type="file"
                  accept="image/jpeg,image/png"
                  (change)="onFileSelected($event)"
                  data-testid="catalog-image-input"
                  class="sr-only"
                />
              </label>
              <p class="text-xs text-muted mt-1">JPG o PNG, max. 2 MB.</p>
            </div>

            <button
              type="submit"
              [disabled]="saving()"
              data-testid="catalog-submit-btn"
              class="credi-btn-primary w-full min-h-[48px]"
            >
              {{ saving() ? 'Guardando producto...' : 'Guardar producto' }}
            </button>
          </form>
        </section>
      </div>
    </app-shell-layout>
  `,
})
export class CatalogPageComponent implements OnInit {
  private readonly catalogApi = inject(StoreCatalogApiService);
  private readonly authService = inject(AuthService);
  public readonly operationalClock = inject(OperationalClockService);
  public readonly connectivity = inject(OfflineConnectivityService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  /** Available unit of measure options. */
  public readonly units = UNITS;

  /** Loaded store products. */
  public readonly products = signal<ProductItem[]>([]);

  /** Search input value. */
  public readonly searchTerm = signal('');

  /** Active category filter chip. */
  public readonly selectedCategory = signal<string>('Todos');

  /** Active product status filter chip ('ACTIVO' by default). */
  public readonly statusFilter = signal<CatalogStatusFilter>('ACTIVO');

  /** Current 1-based page index for client-side pagination. */
  public readonly currentPage = signal<number>(1);

  /** Fixed number of products displayed per catalog page. */
  public readonly pageSize = CATALOG_PAGE_SIZE;

  /** List loading state. */
  public readonly listState = signal<'loading' | 'ready' | 'error'>('loading');

  /** List loading error text. */
  public readonly listError = signal('');

  /** Inline action error for status toggles. */
  public readonly actionError = signal<string | null>(null);

  /** ID of product currently toggling status. */
  public readonly togglingId = signal<string | null>(null);

  /** Product ID currently loaded in the form for editing, or null for creation. */
  public readonly editingProductId = signal<string | null>(null);

  /** Form submission guard flag for inline field errors. */
  public readonly submitted = signal(false);

  /** Form submission state. */
  public readonly saving = signal(false);

  /** Form error banner text. */
  public readonly formError = signal<string | null>(null);

  /** Form success banner text. */
  public readonly formSuccess = signal<string | null>(null);

  /** Selected JPG/PNG file pending upload on save. */
  public readonly selectedFile = signal<File | null>(null);

  /** Selected stock photo path bound to SaveProductRequest.imageUrl. */
  public readonly selectedStockImageUrl = signal<string | null>(null);

  /** Data URL or stock asset preview for the product image box. */
  public readonly imagePreviewUrl = signal<string | null>(null);

  /** Stock photo search loading indicator. */
  public readonly searchingStock = signal(false);

  /** Matched stock image suggestions shown below the description input. */
  public readonly stockSuggestions = signal<StockImageSuggestion[]>([]);

  /** Reactive product creation/edition form. */
  public readonly productForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, productCodeValidator(), Validators.maxLength(30)]],
    unitOfMeasure: ['Bolsa', [Validators.required]],
    category: ['Abarrotes', [Validators.required]],
    description: ['', [Validators.required, trimmedNonBlankValidator(), Validators.maxLength(200)]],
    brand: ['', [Validators.required, trimmedNonBlankValidator(), Validators.maxLength(100)]],
    provider: ['', [Validators.maxLength(150)]],
    cashPrice: [0, [Validators.required, Validators.min(0.01)]],
    creditPrice: [0, [Validators.required, Validators.min(0.01)]],
    allowsSinglePayment: [true],
    allowsInstallments: [false],
  });

  /** Dynamic category filter chips derived from catalog products + standard categories. */
  public readonly categoryChips = computed(() => {
    const mapByNorm = new Map<string, string>();
    for (const c of BASE_CATEGORIES) {
      mapByNorm.set(this.normalizeCat(c), c);
    }
    for (const p of this.products()) {
      const cat = (p.category ?? '').trim();
      if (cat && !mapByNorm.has(this.normalizeCat(cat))) {
        mapByNorm.set(this.normalizeCat(cat), cat);
      }
    }
    return Array.from(mapByNorm.values());
  });

  /** Form category dropdown options preserving standard accents cleanly. */
  public readonly formCategories = computed(() => this.categoryChips());

  /** Products matching search and category filters before applying the status chip. */
  private readonly matchingBaseProducts = computed(() => {
    const query = this.searchTerm().trim().toLowerCase();
    const cat = this.selectedCategory();

    return this.products().filter((p) => {
      if (cat !== 'Todos') {
        if (this.normalizeCat(p.category) !== this.normalizeCat(cat)) {
          return false;
        }
      }
      if (query.length === 0) {
        return true;
      }
      return (
        p.code.toLowerCase().includes(query) ||
        p.description.toLowerCase().includes(query) ||
        (p.brand ?? '').toLowerCase().includes(query)
      );
    });
  });

  /** Per-status counts computed across the current search and category selection. */
  public readonly statusCounts = computed(() => {
    const items = this.matchingBaseProducts();
    let activo = 0;
    let agotado = 0;
    let baja = 0;
    for (const item of items) {
      if (item.status === 'ACTIVO') {
        activo += 1;
      } else if (item.status === 'AGOTADO') {
        agotado += 1;
      } else if (item.status === 'BAJA') {
        baja += 1;
      }
    }
    return {
      ACTIVO: activo,
      AGOTADO: agotado,
      BAJA: baja,
      TODOS: items.length,
    };
  });

  /** Status filter chips metadata with live counts. */
  public readonly statusFilterOptions = computed<
    { value: CatalogStatusFilter; label: string; count: number }[]
  >(() => {
    const counts = this.statusCounts();
    return [
      { value: 'ACTIVO', label: 'Activos', count: counts.ACTIVO },
      { value: 'AGOTADO', label: 'Agotados', count: counts.AGOTADO },
      { value: 'BAJA', label: 'Dados de baja', count: counts.BAJA },
      { value: 'TODOS', label: 'Todos', count: counts.TODOS },
    ];
  });

  /** Filtered catalog list derived from search, category, and status filter chip. */
  public readonly filteredProducts = computed(() => {
    const status = this.statusFilter();
    const base = this.matchingBaseProducts();
    if (status === 'TODOS') {
      return base;
    }
    return base.filter((p) => p.status === status);
  });

  /** Total pages available for the current filtered product list. */
  public readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredProducts().length / this.pageSize)),
  );

  /** Current page clamped within [1, totalPages()]. */
  public readonly safeCurrentPage = computed(() =>
    Math.min(Math.max(1, this.currentPage()), this.totalPages()),
  );

  /** Slice of filteredProducts displayed on the active page (8 items max). */
  public readonly paginatedProducts = computed(() => {
    const page = this.safeCurrentPage();
    const start = (page - 1) * this.pageSize;
    return this.filteredProducts().slice(start, start + this.pageSize);
  });

  constructor() {
    effect(() => {
      this.searchTerm();
      this.selectedCategory();
      this.statusFilter();
      untracked(() => this.currentPage.set(1));
    });
    this.productForm.controls.description.valueChanges
      .pipe(
        map((val) => val.trim()),
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((query) => {
          if (query.length < 2) {
            return of([] as StockImageSuggestion[]);
          }
          this.searchingStock.set(true);
          return this.catalogApi.searchStockImages(query, 6).pipe(catchError(() => of([])));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((results) => {
        this.searchingStock.set(false);
        this.stockSuggestions.set(results);
      });
  }

  /**
   * Loads store catalog products on page initialization.
   */
  public ngOnInit(): void {
    this.loadProducts();
  }

  /**
   * Returns authenticated store commercial name.
   *
   * @returns Store name string.
   */
  public storeName(): string {
    return this.authService.user()?.storeName || 'Mi tienda';
  }

  /**
   * Formats today's operational clock date and time for the catalog header.
   *
   * @returns DD/MM/YYYY · HH:mm label.
   */
  public todayLabel(): string {
    return this.operationalClock.todayLabel();
  }

  /**
   * Returns whether field-level validation feedback should be displayed for a product form control.
   *
   * @param controlName Key of productForm.controls.
   * @returns True when invalid after user interaction or submit attempt.
   */
  public showFieldError(controlName: keyof typeof this.productForm.controls): boolean {
    return shouldShowControlError(this.productForm.controls[controlName], this.submitted());
  }

  /**
   * Returns explicit Spanish validation feedback for the product code input.
   *
   * @returns Validation error message string.
   */
  public codeErrorMessage(): string {
    const ctrl = this.productForm.controls.code;
    if (ctrl.hasError('required')) {
      return 'Error: ingresa el codigo del producto.';
    }
    return 'Error: usa 2 a 30 caracteres (letras, numeros o guion, ej. ABA-014).';
  }

  /**
   * Queries GET /api/store/products?includeInactive=true.
   */
  public loadProducts(): void {
    this.listState.set('loading');
    this.actionError.set(null);

    this.catalogApi.listProducts({ includeInactive: true }).subscribe({
      next: (items) => {
        this.products.set(items);
        this.listState.set('ready');
      },
      error: (err: unknown) => {
        this.listError.set(extractErrorMessage(err, 'No se pudo cargar el catalogo de productos.'));
        this.listState.set('error');
      },
    });
  }

  /**
   * Explicitly searches stock photos matching the current product description.
   */
  public searchStockPhotos(): void {
    const query = this.productForm.controls.description.value.trim();
    this.searchingStock.set(true);
    this.catalogApi.searchStockImages(query, 6).subscribe({
      next: (results) => {
        this.searchingStock.set(false);
        this.stockSuggestions.set(results);
      },
      error: () => {
        this.searchingStock.set(false);
        this.stockSuggestions.set([]);
      },
    });
  }

  /**
   * Binds a chosen curated stock image URL into the form state and updates the live preview.
   *
   * @param option Selected StockImageSuggestion card.
   */
  public selectStockImage(option: StockImageSuggestion): void {
    this.selectedFile.set(null);
    this.selectedStockImageUrl.set(option.imageUrl);
    this.imagePreviewUrl.set(option.imageUrl);
  }

  /**
   * Updates search query and resets pagination to page 1.
   *
   * @param value Search input text.
   */
  public onSearchChange(value: string): void {
    this.searchTerm.set(value);
    this.currentPage.set(1);
  }

  /**
   * Selects a category filter chip and resets pagination to page 1.
   *
   * @param category Target category or 'Todos'.
   */
  public selectCategory(category: string): void {
    this.selectedCategory.set(category);
    this.currentPage.set(1);
  }

  /**
   * Selects a status filter chip and resets pagination to page 1.
   *
   * @param status Target status filter ('ACTIVO' | 'AGOTADO' | 'BAJA' | 'TODOS').
   */
  public selectStatusFilter(status: CatalogStatusFilter): void {
    this.statusFilter.set(status);
    this.currentPage.set(1);
  }

  /**
   * Navigates to the previous catalog page when available.
   */
  public goToPreviousPage(): void {
    this.currentPage.set(Math.max(1, this.safeCurrentPage() - 1));
  }

  /**
   * Navigates to the next catalog page when available.
   */
  public goToNextPage(): void {
    this.currentPage.set(Math.min(this.totalPages(), this.safeCurrentPage() + 1));
  }

  /**
   * Resets search, category, and status filters to show all products from page 1.
   */
  public clearFilters(): void {
    this.searchTerm.set('');
    this.selectedCategory.set('Todos');
    this.statusFilter.set('TODOS');
    this.currentPage.set(1);
  }

  /**
   * Formats product status code into readable Spanish badge text.
   *
   * @param status ProductStatus enum.
   * @returns Spanish badge text.
   */
  public statusBadgeLabel(status: ProductStatus): string {
    switch (status) {
      case 'ACTIVO':
        return 'Activo';
      case 'AGOTADO':
        return 'Agotado';
      case 'BAJA':
        return 'De baja';
    }
  }

  /**
   * Resolves local product image URL with fallback to /assets/products/default-product.jpg.
   *
   * @param product Product item.
   * @returns Safe image asset path.
   */
  public productImage(product: ProductItem): string {
    return resolveProductImageUrl(product.imageUrl, product.code);
  }

  /**
   * Replaces broken thumbnail URLs with the default local JPEG fallback safely.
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
   * Formats allowed credit modality copy consistently across catalog cards.
   *
   * @param product Product record.
   * @returns Spanish modality label.
   */
  public modalityLabel(product: ProductItem): string {
    if (!product.allowsSinglePayment && product.allowsInstallments) {
      return 'Solo en cuotas';
    }
    return product.allowsInstallments ? 'Admite cuotas' : 'Solo fin de mes';
  }

  /**
   * Loads a product into the right-hand form for editing.
   *
   * @param product Target product record.
   */
  public editProduct(product: ProductItem): void {
    this.editingProductId.set(product.id);
    this.formError.set(null);
    this.formSuccess.set(null);
    this.selectedFile.set(null);
    this.selectedStockImageUrl.set(product.imageUrl ?? null);
    this.imagePreviewUrl.set(
      product.imageUrl ? resolveProductImageUrl(product.imageUrl, product.code) : null,
    );

    const normalizedUnit =
      product.unitOfMeasure?.trim().toLowerCase() === 'litros' ? 'Litro' : product.unitOfMeasure;

    this.productForm.patchValue({
      code: product.code,
      unitOfMeasure: normalizedUnit,
      category: product.category,
      description: product.description,
      brand: product.brand ?? '',
      provider: product.provider ?? '',
      cashPrice: product.cashPrice,
      creditPrice: product.creditPrice,
      allowsSinglePayment: product.allowsSinglePayment,
      allowsInstallments: product.allowsInstallments,
    });
  }

  /**
   * Resets the product form back to creation mode.
   */
  public cancelEdit(): void {
    this.editingProductId.set(null);
    this.submitted.set(false);
    this.selectedFile.set(null);
    this.selectedStockImageUrl.set(null);
    this.imagePreviewUrl.set(null);
    this.stockSuggestions.set([]);
    this.formError.set(null);
    this.productForm.reset({
      code: '',
      unitOfMeasure: 'Bolsa',
      category: 'Abarrotes',
      description: '',
      brand: '',
      provider: '',
      cashPrice: 0,
      creditPrice: 0,
      allowsSinglePayment: true,
      allowsInstallments: false,
    });
  }

  /**
   * Updates a product's logical status via PATCH /api/store/products/:id/status.
   *
   * @param product Target product item.
   * @param targetStatus Target ProductStatus ('ACTIVO' | 'AGOTADO' | 'BAJA').
   */
  public setProductStatus(product: ProductItem, targetStatus: ProductStatus): void {
    this.togglingId.set(product.id);
    this.actionError.set(null);

    this.catalogApi.updateProductStatus(product.id, targetStatus).subscribe({
      next: () => {
        this.togglingId.set(null);
        this.loadProducts();
      },
      error: (err: unknown) => {
        this.togglingId.set(null);
        this.actionError.set(extractErrorMessage(err, 'No se pudo cambiar el estado del producto.'));
      },
    });
  }

  /**
   * Toggles a product between ACTIVO and BAJA via PATCH /api/store/products/:id/status.
   *
   * @param product Target product item.
   */
  public toggleProductStatus(product: ProductItem): void {
    const targetStatus: ProductStatus = product.status === 'ACTIVO' ? 'BAJA' : 'ACTIVO';
    this.setProductStatus(product, targetStatus);
  }

  /**
   * Validates selected JPG/PNG image size (<= 2 MB) and updates preview.
   *
   * @param event File input change event.
   */
  public onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.formError.set(null);

    if (!file) {
      return;
    }
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      this.formError.set('Solo se admiten imagenes JPG o PNG.');
      input.value = '';
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      this.formError.set('La imagen supera el limite permitido de 2 MB.');
      input.value = '';
      return;
    }

    this.selectedFile.set(file);
    this.selectedStockImageUrl.set(null);
    const reader = new FileReader();
    reader.onload = () => {
      this.imagePreviewUrl.set(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.readAsDataURL(file);
  }

  /**
   * Validates product pricing rules and submits create/update + optional stock/file image.
   */
  public submitProduct(): void {
    this.submitted.set(true);
    this.formError.set(null);
    this.formSuccess.set(null);

    if (this.productForm.invalid) {
      if (this.productForm.controls.code.hasError('invalidProductCode')) {
        this.formError.set(
          'El codigo debe tener entre 2 y 30 caracteres (letras, numeros o guion, ej. ABA-014).',
        );
      } else {
        this.formError.set('Completa todos los campos obligatorios marcados con *.');
      }
      return;
    }

    const raw = this.productForm.getRawValue();
    const cash = Number(raw.cashPrice);
    const credit = Number(raw.creditPrice);

    if (cash <= 0) {
      this.formError.set('El precio al contado debe ser mayor a 0.00.');
      return;
    }
    if (credit < cash) {
      this.formError.set('El precio de lista al credito debe ser mayor o igual al precio al contado.');
      return;
    }
    if (!raw.allowsSinglePayment && !raw.allowsInstallments) {
      this.formError.set('Selecciona al menos una modalidad de credito (Pago unico o En cuotas).');
      return;
    }

    const fileToUpload = this.selectedFile();
    const payload: SaveProductRequest = {
      code: raw.code.trim().toUpperCase(),
      unitOfMeasure: raw.unitOfMeasure,
      category: raw.category,
      description: raw.description.trim(),
      brand: raw.brand.trim() || null,
      provider: raw.provider.trim() || null,
      cashPrice: cash,
      creditPrice: credit,
      allowsSinglePayment: raw.allowsSinglePayment,
      allowsInstallments: raw.allowsInstallments,
      imageUrl: fileToUpload ? null : this.selectedStockImageUrl(),
    };

    const editingId = this.editingProductId();
    this.saving.set(true);

    const save$ = editingId
      ? this.catalogApi.updateProduct(editingId, payload)
      : this.catalogApi.createProduct(payload);

    save$
      .pipe(
        switchMap((saved) =>
          fileToUpload ? this.catalogApi.uploadProductImage(saved.id, fileToUpload) : of(saved),
        ),
      )
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.formSuccess.set(
            editingId
              ? `Producto ${saved.code} actualizado correctamente.`
              : `Producto ${saved.code} agregado al catalogo.`,
          );
          this.cancelEdit();
          this.loadProducts();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.formError.set(extractErrorMessage(err, 'No se pudo guardar el producto.'));
        },
      });
  }

  /**
   * Formats store price in PEN soles.
   *
   * @param amount Monetary price.
   * @returns Formatted price string.
   */
  public formatMoney(amount: number): string {
    return formatCurrency(amount, 'PEN');
  }

  private normalizeCat(value: string): string {
    return (value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }
}
