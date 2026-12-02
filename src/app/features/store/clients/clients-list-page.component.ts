import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { StoreClientsApiService } from '../../../core/api/store-clients-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { ClientHealthStatus, ClientSummary } from '../../../core/models/domain.models';
import { extractErrorMessage, formatCurrency, formatRatePercent } from '../../../core/utils/format.util';
import { OutlineIconComponent } from '../../../shared/components/outline-icon/outline-icon.component';
import { ShellLayoutComponent } from '../../../shared/components/shell-layout/shell-layout.component';
import { UiStateComponent } from '../../../shared/components/ui-state/ui-state.component';

/**
 * Screen 3 (list view): Store client portfolio overview with health badges and credit bar (/store/clients).
 */
@Component({
  selector: 'app-clients-list-page',
  standalone: true,
  imports: [FormsModule, RouterLink, OutlineIconComponent, ShellLayoutComponent, UiStateComponent],
  template: `
    <app-shell-layout pageTitle="Clientes" [contextSubtitle]="storeName()">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div>
          <p class="text-xs font-medium text-emerald">{{ storeName() }}</p>
          <h1 class="text-2xl font-extrabold text-ink tracking-tight">Clientes a crédito</h1>
        </div>
        <a
          routerLink="/store/clients/new"
          data-testid="clients-new-btn"
          class="credi-btn-primary shrink-0"
        >
          <app-outline-icon name="plus" [size]="18"></app-outline-icon>
          <span>Nuevo cliente</span>
        </a>
      </div>

      <!-- Search & Status Chips -->
      <div class="space-y-3 mb-5">
        <search aria-label="Buscar clientes">
          <div class="credi-input-group">
            <span class="credi-input-group-addon">
              <app-outline-icon name="search" [size]="18"></app-outline-icon>
            </span>
            <input
              type="search"
              [ngModel]="searchTerm()"
              (ngModelChange)="searchTerm.set($event)"
              placeholder="Buscar por DNI, codigo o nombre"
              aria-label="Buscar cliente por DNI, codigo o nombre"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              data-testid="clients-search-input"
              class="credi-input-group-control"
            />
          </div>
        </search>

        <div class="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filtrar clientes por estado">
          @for (chip of healthFilters; track chip.value) {
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="healthFilter() === chip.value"
              (click)="healthFilter.set(chip.value)"
              [attr.data-testid]="'clients-filter-' + chip.value"
              class="min-h-[44px] px-4 rounded-full text-xs font-semibold border transition-colors"
              [class.bg-emerald]="healthFilter() === chip.value"
              [class.text-white]="healthFilter() === chip.value"
              [class.border-emerald]="healthFilter() === chip.value"
              [class.bg-white]="healthFilter() !== chip.value"
              [class.text-slate]="healthFilter() !== chip.value"
              [class.border-border]="healthFilter() !== chip.value"
            >
              {{ chip.label }}
            </button>
          }
        </div>
      </div>

      @if (state() === 'loading') {
        <app-ui-state mode="loading" title="Cargando cartera de clientes..." testIdPrefix="clients-list" />
      } @else if (state() === 'error') {
        <app-ui-state
          mode="error"
          title="No se pudieron cargar los clientes"
          [message]="errorMessage()"
          testIdPrefix="clients-list"
          (action)="loadClients()"
        />
      } @else if (filteredClients().length === 0) {
        <app-ui-state
          mode="empty"
          title="Sin clientes para mostrar"
          [message]="searchTerm() || healthFilter() !== 'TODOS' ? 'Ningún cliente coincide con los filtros actuales.' : 'Registra tu primer casero con sus condiciones de crédito y consentimiento Ley 27291.'"
          [actionLabel]="searchTerm() || healthFilter() !== 'TODOS' ? 'Limpiar filtros' : 'Registrar cliente'"
          testIdPrefix="clients-list"
          (action)="handleEmptyAction()"
        />
      } @else {
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="clients-list">
          @for (client of filteredClients(); track client.id) {
            <article
              [attr.data-testid]="'client-card-' + client.clientCode"
              class="credi-card p-4 space-y-3.5"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-10 h-10 rounded-full bg-emerald-soft text-emerald font-bold text-sm flex items-center justify-center shrink-0">
                    {{ initials(client.fullName) }}
                  </div>
                  <div class="min-w-0">
                    <h2 class="text-base font-bold text-ink truncate">{{ client.fullName }}</h2>
                    <p class="text-xs text-slate tabular-nums truncate">
                      {{ client.clientCode }} · {{ client.documentType }} {{ client.documentNumber }}
                    </p>
                  </div>
                </div>

                <span
                  [attr.data-testid]="'client-badge-' + client.clientCode"
                  class="shrink-0 px-2.5 py-1 rounded-[6px] text-xs font-semibold"
                  [class.bg-emerald-soft]="client.healthStatus === 'AL_DIA'"
                  [class.text-emerald]="client.healthStatus === 'AL_DIA'"
                  [class.bg-grace-bg]="client.healthStatus === 'CON_ATRASO'"
                  [class.text-grace-text]="client.healthStatus === 'CON_ATRASO'"
                  [class.bg-danger-bg]="client.healthStatus === 'BLOQUEADO'"
                  [class.text-danger]="client.healthStatus === 'BLOQUEADO'"
                >
                  {{ healthLabel(client) }}
                </span>
              </div>

              <!-- Credit Usage Progress Bar -->
              <div class="space-y-1.5">
                <div class="flex items-center justify-between text-xs tabular-nums">
                  <span class="text-slate">
                    Línea <strong class="text-ink">{{ formatMoney(client.creditLimit, client.currency) }}</strong>
                    · Deuda <strong class="text-ink">{{ formatMoney(client.currentDebt, client.currency) }}</strong>
                  </span>
                  <span
                    class="font-bold"
                    [class.text-emerald]="client.availableCredit > 0"
                    [class.text-danger]="client.availableCredit <= 0"
                  >
                    Disp. {{ formatMoney(client.availableCredit, client.currency) }}
                  </span>
                </div>
                <div class="w-full h-2 rounded-full bg-gray-100 overflow-hidden">
                  <div
                    class="h-full rounded-full transition-all"
                    [style.width.%]="usagePercent(client)"
                    [class.bg-emerald]="client.healthStatus === 'AL_DIA'"
                    [class.bg-amber-500]="client.healthStatus === 'CON_ATRASO'"
                    [class.bg-danger]="client.healthStatus === 'BLOQUEADO'"
                  ></div>
                </div>
              </div>

              <p
                [attr.data-testid]="'client-due-today-' + client.clientCode"
                class="inline-flex max-w-full self-start rounded-full px-2.5 py-1 text-xs font-bold tabular-nums"
                [class.bg-grace-bg]="(client.totalDueToday ?? 0) > 0 && client.healthStatus !== 'BLOQUEADO'"
                [class.text-grace-text]="(client.totalDueToday ?? 0) > 0 && client.healthStatus !== 'BLOQUEADO'"
                [class.bg-danger-bg]="(client.totalDueToday ?? 0) > 0 && client.healthStatus === 'BLOQUEADO'"
                [class.text-danger]="(client.totalDueToday ?? 0) > 0 && client.healthStatus === 'BLOQUEADO'"
                [class.bg-gray-100]="(client.totalDueToday ?? 0) <= 0"
                [class.text-slate]="(client.totalDueToday ?? 0) <= 0"
              >
                Exigible hoy: {{ formatMoney(client.totalDueToday ?? 0, client.currency) }}
              </p>

              <p class="text-xs text-muted tabular-nums">
                TEA {{ formatRate(client.compAnnualEffectiveRateDecimal) }} · Corte día {{ client.cutoffDay }} · Pago día {{ padDay(client.paymentDay) }} · Máx. {{ client.maxInstallments }} cuotas
              </p>

              <div class="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2">
                <a
                  [routerLink]="['/store/clients', client.id, 'edit']"
                  [attr.data-testid]="'client-edit-link-' + client.clientCode"
                  class="credi-btn-secondary text-xs flex-1 sm:flex-none"
                >
                  <app-outline-icon name="edit" [size]="14"></app-outline-icon>
                  <span>Editar condiciones</span>
                </a>
                <a
                  [routerLink]="['/store/accounts', client.id]"
                  [attr.data-testid]="'client-account-link-' + client.clientCode"
                  class="credi-btn-secondary text-xs text-emerald border-emerald/40 hover:bg-emerald-soft flex-1 sm:flex-none"
                >
                  <app-outline-icon name="journal" [size]="14"></app-outline-icon>
                  <span>Estado de cuenta</span>
                </a>
              </div>
            </article>
          }
        </div>
      }
    </app-shell-layout>
  `,
})
export class ClientsListPageComponent implements OnInit {
  private readonly clientsApi = inject(StoreClientsApiService);
  private readonly authService = inject(AuthService);

  /** Loaded store clients array. */
  public readonly clients = signal<ClientSummary[]>([]);

  /** Current search query string. */
  public readonly searchTerm = signal('');

  /** Selected health status filter chip. */
  public readonly healthFilter = signal<'TODOS' | ClientHealthStatus>('TODOS');

  /** View presentation state. */
  public readonly state = signal<'loading' | 'ready' | 'error'>('loading');

  /** Error detail text when loading fails. */
  public readonly errorMessage = signal('');

  /** Filter chips configuration. */
  public readonly healthFilters: { label: string; value: 'TODOS' | ClientHealthStatus }[] = [
    { label: 'Todos', value: 'TODOS' },
    { label: 'Al día', value: 'AL_DIA' },
    { label: 'Con atraso', value: 'CON_ATRASO' },
    { label: 'Bloqueados', value: 'BLOQUEADO' },
  ];

  /** Filtered client list derived reactively from search and chip filters. */
  public readonly filteredClients = computed(() => {
    const query = this.searchTerm().trim().toLowerCase();
    const health = this.healthFilter();
    return this.clients().filter((client) => {
      const matchesHealth = health === 'TODOS' || client.healthStatus === health;
      const matchesQuery =
        query.length === 0 ||
        client.fullName.toLowerCase().includes(query) ||
        client.documentNumber.toLowerCase().includes(query) ||
        client.clientCode.toLowerCase().includes(query);
      return matchesHealth && matchesQuery;
    });
  });

  /**
   * Loads the store's client list on component initialization.
   */
  public ngOnInit(): void {
    this.loadClients();
  }

  /**
   * Returns the authenticated store name for page headers.
   *
   * @returns Store commercial name.
   */
  public storeName(): string {
    return this.authService.user()?.storeName || 'Mi tienda';
  }

  /**
   * Fetches all store clients from GET /api/store/clients.
   */
  public loadClients(): void {
    this.state.set('loading');
    this.clientsApi.listClients().subscribe({
      next: (items) => {
        this.clients.set(items);
        this.state.set('ready');
      },
      error: (err: unknown) => {
        this.errorMessage.set(extractErrorMessage(err, 'No se pudo cargar el padrón de clientes.'));
        this.state.set('error');
      },
    });
  }

  /**
   * Handles empty state CTA by resetting filters or navigating to creation.
   */
  public handleEmptyAction(): void {
    if (this.searchTerm() || this.healthFilter() !== 'TODOS') {
      this.searchTerm.set('');
      this.healthFilter.set('TODOS');
    }
  }

  /**
   * Computes two-letter uppercase initials for the client avatar badge.
   *
   * @param fullName Client full name.
   * @returns Two-character initials string.
   */
  public initials(fullName: string): string {
    const parts = fullName.trim().split(/\s+/);
    const first = parts[0]?.[0] ?? '';
    const second = parts[1]?.[0] ?? '';
    return `${first}${second}`.toUpperCase() || 'CL';
  }

  /**
   * Formats health status and overdue days into a clean Spanish badge string.
   *
   * @param client Client summary record.
   * @returns Badge label without emojis.
   */
  public healthLabel(client: ClientSummary): string {
    if (client.healthStatus === 'BLOQUEADO') {
      return 'Bloqueado';
    }
    if (client.healthStatus === 'CON_ATRASO') {
      return client.overdueDays > 0 ? `Con atraso · ${client.overdueDays} d` : 'Con atraso';
    }
    return 'Al día';
  }

  /**
   * Calculates credit utilization percentage clamped between 0 and 100.
   *
   * @param client Client summary record.
   * @returns Utilization percentage for progress bar width.
   */
  public usagePercent(client: ClientSummary): number {
    if (client.creditLimit <= 0) {
      return 0;
    }
    return Math.min(100, Math.max(0, (client.currentDebt / client.creditLimit) * 100));
  }

  /**
   * Formats currency amount using Peruvian ledger symbols.
   *
   * @param amount Monetary amount.
   * @param currency Currency code ('PEN' or 'USD').
   * @returns Formatted currency string.
   */
  public formatMoney(amount: number, currency: 'PEN' | 'USD'): string {
    return formatCurrency(amount, currency);
  }

  /**
   * Formats annual effective rate with 2 decimals.
   *
   * @param decimalRate Decimal fraction rate.
   * @returns Percentage string.
   */
  public formatRate(decimalRate: number): string {
    return formatRatePercent(decimalRate, 2);
  }

  /**
   * Pads day of month to 2 digits (e.g. '05').
   *
   * @param day Day integer 1..28.
   * @returns Two-digit day string.
   */
  public padDay(day: number): string {
    return String(day).padStart(2, '0');
  }
}
