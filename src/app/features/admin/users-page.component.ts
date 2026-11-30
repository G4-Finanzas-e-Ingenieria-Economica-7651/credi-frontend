import { Component, ElementRef, computed, effect, inject, OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AdminApiService } from '../../core/api/admin-api.service';
import { LifecycleApiService } from '../../core/api/lifecycle-api.service';
import { AdminUserSummary, UserRole, UserStatus } from '../../core/models/domain.models';
import { AdminAccountRequestItem } from '../../core/models/lifecycle.models';
import {
  extractErrorMessage,
  formatCurrency,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
} from '../../core/utils/format.util';
import { OutlineIconComponent } from '../../shared/components/outline-icon/outline-icon.component';
import { ShellLayoutComponent } from '../../shared/components/shell-layout/shell-layout.component';
import { UiStateComponent } from '../../shared/components/ui-state/ui-state.component';
import {
  finishDialogOutsidePointer,
  startDialogOutsidePointer,
  syncNativeDialogOpen,
} from '../../shared/utils/dialog.util';

/**
 * System Admin user management screen (/admin/users) supporting status updates and temporary password resets.
 */
@Component({
  selector: 'app-admin-users-page',
  standalone: true,
  imports: [FormsModule, OutlineIconComponent, ShellLayoutComponent, UiStateComponent],
  template: `
    <app-shell-layout pageTitle="Usuarios" contextSubtitle="Credi · Administrador del sistema">
      <div class="mb-5">
        <p class="text-xs font-medium text-emerald">Credi · Administrador del sistema</p>
        <h1 class="text-2xl font-extrabold text-ink tracking-tight">Usuarios y solicitudes</h1>
        <p class="text-sm text-slate mt-1">
          Consulta cuentas de administradores y clientes, actualiza su estado, genera claves temporales o atiende solicitudes.
        </p>
      </div>

      <!-- Top Tabs -->
      <div
        role="tablist"
        aria-label="Secciones de usuarios y solicitudes"
        class="inline-flex flex-wrap gap-1 p-1 rounded-[12px] bg-gray-100 border border-border mb-5"
      >
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="activeTab() === 'users'"
          (click)="selectTab('users')"
          data-testid="users-tab-users"
          class="min-h-[44px] px-4 rounded-[9px] text-sm font-semibold transition-all"
          [class.bg-white]="activeTab() === 'users'"
          [class.text-emerald]="activeTab() === 'users'"
          [class.shadow-sm]="activeTab() === 'users'"
          [class.text-slate]="activeTab() !== 'users'"
        >
          Usuarios
        </button>
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="activeTab() === 'requests'"
          (click)="selectTab('requests')"
          data-testid="users-tab-requests"
          class="min-h-[44px] px-4 rounded-[9px] text-sm font-semibold transition-all"
          [class.bg-white]="activeTab() === 'requests'"
          [class.text-emerald]="activeTab() === 'requests'"
          [class.shadow-sm]="activeTab() === 'requests'"
          [class.text-slate]="activeTab() !== 'requests'"
        >
          Solicitudes pendientes ({{ pendingRequestsCount() }})
        </button>
      </div>

      @if (activeTab() === 'users') {
      <!-- Filters -->
      <div class="credi-card p-4 mb-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <search aria-label="Buscar usuarios">
          <div class="credi-input-group">
            <span class="credi-input-group-addon">
              <app-outline-icon name="search" [size]="18"></app-outline-icon>
            </span>
            <input
              type="search"
              [ngModel]="searchTerm()"
              (ngModelChange)="searchTerm.set($event); onFilterChange()"
              placeholder="Buscar por nombre o correo"
              aria-label="Buscar usuario"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              data-testid="users-search-input"
              class="credi-input-group-control"
            />
          </div>
        </search>

        <select
          [ngModel]="roleFilter()"
          (ngModelChange)="roleFilter.set($event); onFilterChange()"
          aria-label="Filtrar por rol"
          data-testid="users-role-select"
          class="credi-input"
        >
          <option value="">Todos los roles</option>
          <option value="ADMIN_NEGOCIO">Administrador de tienda</option>
          <option value="CLIENTE">Cliente</option>
          <option value="ADMIN_SISTEMA">Administrador del sistema</option>
        </select>

        <select
          [ngModel]="statusFilter()"
          (ngModelChange)="statusFilter.set($event); onFilterChange()"
          aria-label="Filtrar por estado"
          data-testid="users-status-select"
          class="credi-input"
        >
          <option value="">Todos los estados</option>
          <option value="ACTIVO">Activo</option>
          <option value="BLOQUEADO">Bloqueado</option>
          <option value="INACTIVO">Inactivo</option>
        </select>
      </div>

      @if (resetPasswordBanner()) {
        <div
          data-testid="users-reset-password-banner"
          class="mb-4 rounded-[12px] border border-emerald-ring bg-emerald-soft p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div class="text-xs sm:text-sm text-ink">
            <span class="font-bold text-emerald">Clave temporal generada</span>
            para {{ resetPasswordBanner()?.email }}:
            <code
              data-testid="users-temp-password"
              class="ml-1 px-2 py-0.5 rounded bg-white border border-emerald-ring font-mono font-bold tabular-nums"
            >
              {{ resetPasswordBanner()?.temporaryPassword }}
            </code>
          </div>
          <button
            type="button"
            (click)="copyPassword(resetPasswordBanner()?.temporaryPassword || '')"
            data-testid="users-copy-password-btn"
            class="credi-btn-secondary text-xs"
          >
            <app-outline-icon [name]="copied() ? 'checkmark' : 'copy'" [size]="15"></app-outline-icon>
            <span>{{ copied() ? 'Copiado' : 'Copiar' }}</span>
          </button>
        </div>
      }

      @if (actionError()) {
        <div
          role="alert"
          data-testid="users-action-error"
          class="mb-4 rounded-[10px] border border-danger-border bg-danger-bg p-3 text-xs font-medium text-danger"
        >
          {{ actionError() }}
        </div>
      }

      @if (state() === 'loading') {
        <app-ui-state mode="loading" title="Cargando usuarios..." testIdPrefix="users-list" />
      } @else if (state() === 'error') {
        <app-ui-state
          mode="error"
          title="No se pudo obtener la lista de usuarios"
          [message]="errorMessage()"
          testIdPrefix="users-list"
          (action)="loadUsers()"
        />
      } @else if (users().length === 0) {
        <app-ui-state
          mode="empty"
          title="No se encontraron usuarios"
          message="Prueba limpiando los filtros de búsqueda o rol."
          actionLabel="Limpiar filtros"
          testIdPrefix="users-list"
          (action)="resetFilters()"
        />
      } @else {
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3" data-testid="users-list">
          @for (user of users(); track user.id) {
            <article [attr.data-testid]="'user-card-' + user.email" class="credi-card p-4 space-y-3">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <h2 class="text-sm font-bold text-ink truncate">{{ user.fullName }}</h2>
                  <p class="text-xs text-slate truncate">{{ user.email }}</p>
                </div>
                <span
                  class="shrink-0 px-2.5 py-1 rounded-[6px] text-xs font-semibold"
                  [class.bg-emerald-soft]="user.status === 'ACTIVO'"
                  [class.text-emerald]="user.status === 'ACTIVO'"
                  [class.bg-grace-bg]="user.status === 'BLOQUEADO'"
                  [class.text-grace-text]="user.status === 'BLOQUEADO'"
                  [class.bg-gray-100]="user.status === 'INACTIVO'"
                  [class.text-slate]="user.status === 'INACTIVO'"
                >
                  {{ user.status }}
                </span>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>{{ formatRole(user.role) }} · {{ user.storeName || 'Plataforma Credi' }}</span>
                <span class="tabular-nums">Alta: {{ formatDate(user.createdAt) }}</span>
              </div>

              <div class="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-1.5">
                  @if (user.status !== 'ACTIVO') {
                    <button
                      type="button"
                      (click)="changeStatus(user, 'ACTIVO')"
                      [attr.data-testid]="'user-activate-' + user.email"
                      class="credi-btn-secondary text-xs text-emerald"
                    >
                      Activar
                    </button>
                  }
                  @if (user.status === 'ACTIVO' && user.role !== 'ADMIN_SISTEMA') {
                    <button
                      type="button"
                      (click)="changeStatus(user, 'BLOQUEADO')"
                      [attr.data-testid]="'user-block-' + user.email"
                      class="credi-btn-secondary text-xs text-danger"
                    >
                      Bloquear
                    </button>
                  }
                </div>

                <button
                  type="button"
                  (click)="resetPassword(user)"
                  [attr.data-testid]="'user-reset-password-' + user.email"
                  class="credi-btn-secondary text-xs"
                >
                  <app-outline-icon name="restore" [size]="14"></app-outline-icon>
                  <span>Clave temporal</span>
                </button>
              </div>
            </article>
          }
        </div>

        <nav
          aria-label="Paginación de usuarios"
          data-testid="users-pagination"
          class="mt-4 credi-card p-3 flex flex-wrap items-center justify-between gap-3"
        >
          <p class="text-xs text-slate tabular-nums" data-testid="users-pagination-summary">
            Página {{ currentPage() + 1 }} de {{ totalPages() }} · {{ totalUsers() }} usuarios
          </p>
          <div class="flex items-center gap-2">
            <button
              type="button"
              [disabled]="currentPage() <= 0"
              (click)="goToPage(currentPage() - 1)"
              data-testid="users-prev-page-btn"
              class="credi-btn-secondary text-xs min-h-[44px]"
            >
              Anterior
            </button>
            <button
              type="button"
              [disabled]="currentPage() + 1 >= totalPages()"
              (click)="goToPage(currentPage() + 1)"
              data-testid="users-next-page-btn"
              class="credi-btn-secondary text-xs min-h-[44px]"
            >
              Siguiente
            </button>
          </div>
        </nav>
      }
      }

      @if (activeTab() === 'requests') {
      <!-- Account Requests Section (BAJA_CUENTA & RECUPERACION_CLAVE) -->
      <section
        aria-labelledby="admin-account-requests-title"
        data-testid="admin-account-requests-section"
        class="credi-card p-5 space-y-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="admin-account-requests-title" class="text-lg font-extrabold text-ink">
              Solicitudes de cuenta
            </h2>
            <p class="text-xs text-slate mt-0.5">
              Atiende o rechaza solicitudes de recuperación de clave y baja de cuenta (SLA 24 h).
            </p>
          </div>
          <button
            type="button"
            (click)="loadAccountRequests()"
            data-testid="admin-account-requests-refresh-btn"
            class="credi-btn-secondary text-xs"
          >
            <app-outline-icon name="restore" [size]="15"></app-outline-icon>
            <span>Actualizar</span>
          </button>
        </div>

        @if (requestsActionError()) {
          <div
            role="alert"
            data-testid="admin-account-requests-action-error"
            class="rounded-[10px] border border-danger-border bg-danger-bg p-3 text-xs font-medium text-danger"
          >
            {{ requestsActionError() }}
          </div>
        }

        @if (requestsState() === 'loading') {
          <app-ui-state mode="loading" title="Cargando solicitudes de cuenta..." testIdPrefix="admin-account-requests" />
        } @else if (requestsState() === 'error') {
          <app-ui-state
            mode="error"
            title="No se pudieron cargar las solicitudes"
            [message]="requestsError()"
            testIdPrefix="admin-account-requests"
            (action)="loadAccountRequests()"
          />
        } @else if (accountRequests().length === 0) {
          <app-ui-state
            mode="empty"
            title="Sin solicitudes de cuenta registradas"
            message="Las solicitudes de recuperación de acceso o baja de cuenta aparecerán aquí."
            testIdPrefix="admin-account-requests"
          />
        } @else {
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3" data-testid="admin-account-requests-list">
            @for (req of accountRequests(); track req.id) {
              <article
                [attr.data-testid]="'admin-account-request-card-' + req.trackingCode"
                class="rounded-[12px] border border-border bg-paper p-4 space-y-2.5"
              >
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="text-[11px] font-mono font-bold text-muted tabular-nums">{{ req.trackingCode }}</p>
                    <h3 class="text-sm font-extrabold text-ink">
                      {{ req.type === 'BAJA_CUENTA' ? 'Baja de cuenta' : 'Recuperación de clave' }}
                    </h3>
                    <p class="text-xs text-slate truncate">Identificador: {{ req.identifier }}</p>
                  </div>
                  <span
                    class="shrink-0 px-2.5 py-1 rounded-[6px] text-[11px] font-bold"
                    [class.bg-emerald-soft]="req.status === 'ATENDIDA'"
                    [class.text-emerald]="req.status === 'ATENDIDA'"
                    [class.bg-grace-bg]="req.status === 'PENDIENTE'"
                    [class.text-grace-text]="req.status === 'PENDIENTE'"
                    [class.bg-danger-bg]="req.status === 'RECHAZADA'"
                    [class.text-danger]="req.status === 'RECHAZADA'"
                  >
                    {{ req.status }}
                  </span>
                </div>

                <div class="text-xs text-slate space-y-0.5">
                  @if (req.reason) {
                    <p>Motivo: <span class="text-ink">{{ req.reason }}</span></p>
                  }
                  <p class="tabular-nums">
                    Obligaciones al solicitar: <strong class="text-ink">{{ formatMoney(req.pendingObligationsAmount, req.currency) }}</strong> ·
                    {{ formatDateTime(req.createdAt) }}
                  </p>
                  @if (req.resolutionNote) {
                    <p class="text-ink">Nota: {{ req.resolutionNote }}</p>
                  }
                </div>

                @if (req.status === 'PENDIENTE') {
                  <div class="pt-2 border-t border-border flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      (click)="openResolveDialog(req, 'RECHAZADA')"
                      [attr.data-testid]="'admin-resolve-rechazada-' + req.trackingCode"
                      class="credi-btn-secondary text-xs text-danger"
                    >
                      Rechazar
                    </button>
                    <button
                      type="button"
                      (click)="openResolveDialog(req, 'ATENDIDA')"
                      [attr.data-testid]="'admin-resolve-atendida-' + req.trackingCode"
                      class="credi-btn-primary text-xs"
                    >
                      Marcar atendida
                    </button>
                  </div>
                }
              </article>
            }
          </div>
        }
      </section>
      }

      <!-- Resolve Account Request Native Dialog -->
      <dialog
        #resolveDialog
        [attr.closedby]="'any'"
        aria-labelledby="resolve-request-title"
        data-testid="admin-resolve-request-dialog"
        (close)="onResolveNativeClose()"
        (pointerdown)="onResolvePointerDown($event)"
        (pointerup)="onResolvePointerUp($event)"
        class="credi-dialog"
      >
        <div class="p-5 space-y-4 overflow-y-auto">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 id="resolve-request-title" class="text-base font-bold text-ink">
                {{ resolveStatus() === 'ATENDIDA' ? 'Atender solicitud' : 'Rechazar solicitud' }}
                {{ resolvingRequest()?.trackingCode }}
              </h2>
              <p class="text-xs text-slate mt-0.5">
                Registra una nota de atención visible al consultar el código de seguimiento.
              </p>
            </div>
            <button
              type="button"
              (click)="resolvingRequest.set(null)"
              aria-label="Cerrar dialogo de resolucion"
              class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] text-slate hover:bg-gray-100"
            >
              <app-outline-icon name="close" [size]="18"></app-outline-icon>
            </button>
          </div>

          <form (ngSubmit)="confirmResolveRequest()" class="space-y-3">
            <div>
              <label for="resolve-request-note" class="block text-sm font-semibold text-ink mb-1">
                Nota de resolución
              </label>
              <input
                id="resolve-request-note"
                name="resolutionNote"
                type="text"
                data-dialog-autofocus
                required
                [(ngModel)]="resolutionNote"
                placeholder="Detalle de la gestión realizada"
                data-testid="admin-resolve-note-input"
                class="credi-input"
              />
            </div>

            <div class="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                (click)="resolvingRequest.set(null)"
                class="credi-btn-secondary"
              >
                Cancelar
              </button>
              <button
                type="submit"
                [disabled]="!resolutionNote.trim() || resolvingSubmitting()"
                data-testid="admin-resolve-confirm-btn"
                class="credi-btn-primary"
              >
                {{ resolvingSubmitting() ? 'Guardando...' : 'Confirmar' }}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </app-shell-layout>
  `,
})
export class AdminUsersPageComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly lifecycleApi = inject(LifecycleApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** Active top tab ('users' | 'requests'). */
  public readonly activeTab = signal<'users' | 'requests'>('users');

  /** Loaded users array. */
  public readonly users = signal<AdminUserSummary[]>([]);

  /** Pagination state for users list. */
  public readonly currentPage = signal(0);
  public readonly pageSize = 30;
  public readonly totalUsers = signal(0);
  public readonly totalPages = signal(1);

  /** Current search query. */
  public readonly searchTerm = signal('');

  /** Selected role filter. */
  public readonly roleFilter = signal<UserRole | ''>('');

  /** Selected status filter. */
  public readonly statusFilter = signal<UserStatus | ''>('');

  /** View state ('loading' | 'ready' | 'error'). */
  public readonly state = signal<'loading' | 'ready' | 'error'>('loading');

  /** Load failure error detail. */
  public readonly errorMessage = signal('');

  /** Inline error banner for user mutations. */
  public readonly actionError = signal<string | null>(null);

  /** Banner displaying the most recently reset temporary password. */
  public readonly resetPasswordBanner = signal<{ email: string; temporaryPassword: string } | null>(
    null,
  );

  /** Clipboard copy feedback flag. */
  public readonly copied = signal(false);

  /** Account requests queue (recovery and closure). */
  public readonly accountRequests = signal<AdminAccountRequestItem[]>([]);
  public readonly pendingRequestsCount = computed(
    () => this.accountRequests().filter((req) => req.status === 'PENDIENTE').length,
  );
  public readonly requestsState = signal<'loading' | 'ready' | 'error'>('loading');
  public readonly requestsError = signal('');
  public readonly requestsActionError = signal<string | null>(null);
  public readonly resolvingRequest = signal<AdminAccountRequestItem | null>(null);
  public readonly resolveStatus = signal<'ATENDIDA' | 'RECHAZADA'>('ATENDIDA');
  public readonly resolvingSubmitting = signal(false);
  public resolutionNote = '';

  private readonly resolveDialogRef = viewChild<ElementRef<HTMLDialogElement>>('resolveDialog');
  private resolveStartedOutside = false;

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.activeTab.set(params.get('tab') === 'requests' ? 'requests' : 'users');
    });

    effect(() => {
      syncNativeDialogOpen(this.resolveDialogRef()?.nativeElement, Boolean(this.resolvingRequest()));
    });
  }

  /**
   * Switches between Users and Account Requests tabs and syncs URL query param.
   *
   * @param tab Target tab key.
   */
  public selectTab(tab: 'users' | 'requests'): void {
    this.activeTab.set(tab);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: tab === 'requests' ? { tab: 'requests' } : {},
      replaceUrl: true,
    });
  }

  /**
   * Loads users and account requests when the page initializes.
   */
  public ngOnInit(): void {
    this.loadUsers();
    this.loadAccountRequests();
  }

  /**
   * Resets to page 0 when filters change and reloads users.
   */
  public onFilterChange(): void {
    this.currentPage.set(0);
    this.loadUsers();
  }

  /**
   * Navigates to a specific users page and reloads results.
   *
   * @param page Zero-based page index.
   */
  public goToPage(page: number): void {
    if (page < 0 || page >= this.totalPages() || page === this.currentPage()) {
      return;
    }
    this.currentPage.set(page);
    this.loadUsers();
  }

  /**
   * Queries GET /api/admin/users with active filter and pagination parameters.
   */
  public loadUsers(): void {
    this.state.set('loading');
    this.actionError.set(null);

    this.adminApi
      .listUsers({
        role: this.roleFilter() || undefined,
        status: this.statusFilter() || undefined,
        q: this.searchTerm(),
        page: this.currentPage(),
        size: this.pageSize,
      })
      .subscribe({
        next: (items) => {
          this.users.set(items);
          const meta = this.adminApi.lastUsersPagination?.();
          if (meta && meta.pages >= 1) {
            this.totalUsers.set(Math.max(meta.total, items.length));
            this.totalPages.set(meta.pages);
          } else {
            this.totalUsers.set(items.length);
            this.totalPages.set(1);
          }
          this.state.set('ready');
        },
        error: (err: unknown) => {
          this.errorMessage.set(extractErrorMessage(err, 'Error al cargar los usuarios.'));
          this.state.set('error');
        },
      });
  }

  /**
   * Resets all filters and reloads users from page 0.
   */
  public resetFilters(): void {
    this.searchTerm.set('');
    this.roleFilter.set('');
    this.statusFilter.set('');
    this.currentPage.set(0);
    this.loadUsers();
  }

  /**
   * Updates a user's operational status via PATCH /api/admin/users/:id/status.
   *
   * @param user Target user record.
   * @param status Target UserStatus.
   */
  public changeStatus(user: AdminUserSummary, status: UserStatus): void {
    this.actionError.set(null);
    this.adminApi.updateUserStatus(user.id, status).subscribe({
      next: () => this.loadUsers(),
      error: (err: unknown) => {
        this.actionError.set(extractErrorMessage(err, 'No se pudo actualizar el estado del usuario.'));
      },
    });
  }

  /**
   * Triggers a temporary password reset via POST /api/admin/users/:id/reset-password.
   *
   * @param user Target user record.
   */
  public resetPassword(user: AdminUserSummary): void {
    this.actionError.set(null);
    this.adminApi.resetUserPassword(user.id).subscribe({
      next: (res) => {
        this.resetPasswordBanner.set({
          email: user.email,
          temporaryPassword: res.temporaryPassword,
        });
        this.loadAccountRequests();
      },
      error: (err: unknown) => {
        this.actionError.set(extractErrorMessage(err, 'No se pudo generar la clave temporal.'));
      },
    });
  }

  /**
   * Copies generated password to clipboard.
   *
   * @param value Temporary password string.
   */
  public copyPassword(value: string): void {
    if (!value || !navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(value).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    });
  }

  /**
   * Formats user role codes into readable Spanish labels.
   *
   * @param role UserRole enum value.
   * @returns Spanish role description.
   */
  public formatRole(role: UserRole): string {
    switch (role) {
      case 'ADMIN_SISTEMA':
        return 'Admin. sistema';
      case 'ADMIN_NEGOCIO':
        return 'Admin. tienda';
      case 'CLIENTE':
        return 'Cliente';
    }
  }

  /**
   * Formats ISO timestamp into DD/MM/YYYY.
   *
   * @param isoValue ISO date string.
   * @returns Formatted date string.
   */
  public formatDate(isoValue: string): string {
    return formatDateDDMMYYYY(isoValue);
  }

  public formatDateTime(isoValue: string | null | undefined): string {
    return formatDateTimeDDMMYYYY(isoValue);
  }

  public formatMoney(amount: number, currency?: string): string {
    return formatCurrency(amount, currency === 'USD' ? 'USD' : 'PEN');
  }

  /**
   * Loads password recovery and account deactivation requests from GET /api/admin/users/requests.
   */
  public loadAccountRequests(): void {
    this.requestsState.set('loading');
    this.requestsActionError.set(null);

    this.lifecycleApi.listAdminAccountRequests().subscribe({
      next: (items) => {
        this.accountRequests.set(items);
        this.requestsState.set('ready');
      },
      error: (err: unknown) => {
        this.requestsError.set(
          extractErrorMessage(err, 'No se pudieron cargar las solicitudes de cuenta.'),
        );
        this.requestsState.set('error');
      },
    });
  }

  /**
   * Opens the resolution dialog for an account request.
   *
   * @param req Target AdminAccountRequestItem.
   * @param targetStatus Desired resolution ('ATENDIDA' or 'RECHAZADA').
   */
  public openResolveDialog(
    req: AdminAccountRequestItem,
    targetStatus: 'ATENDIDA' | 'RECHAZADA',
  ): void {
    this.resolveStatus.set(targetStatus);
    this.resolutionNote =
      targetStatus === 'ATENDIDA'
        ? 'Solicitud verificada y atendida por administración.'
        : 'Solicitud rechazada tras validación administrativa.';
    this.requestsActionError.set(null);
    this.resolvingRequest.set(req);
  }

  /**
   * Submits POST /api/admin/users/requests/{id}/resolve with the entered status and note.
   */
  public confirmResolveRequest(): void {
    const req = this.resolvingRequest();
    const note = this.resolutionNote.trim();
    if (!req || !note) {
      return;
    }

    this.resolvingSubmitting.set(true);
    this.requestsActionError.set(null);

    this.lifecycleApi
      .resolveAdminAccountRequest(req.id, {
        status: this.resolveStatus(),
        resolutionNote: note,
      })
      .subscribe({
        next: () => {
          this.resolvingSubmitting.set(false);
          this.resolvingRequest.set(null);
          this.loadAccountRequests();
          this.loadUsers();
        },
        error: (err: unknown) => {
          this.resolvingSubmitting.set(false);
          this.requestsActionError.set(
            extractErrorMessage(err, 'No se pudo resolver la solicitud de cuenta.'),
          );
        },
      });
  }

  public onResolveNativeClose(): void {
    if (this.resolvingRequest()) {
      this.resolvingRequest.set(null);
    }
  }

  public onResolvePointerDown(event: PointerEvent): void {
    const dialog = this.resolveDialogRef()?.nativeElement;
    if (dialog) {
      this.resolveStartedOutside = startDialogOutsidePointer(event, dialog);
    }
  }

  public onResolvePointerUp(event: PointerEvent): void {
    const dialog = this.resolveDialogRef()?.nativeElement;
    if (dialog && finishDialogOutsidePointer(this.resolveStartedOutside, event, dialog)) {
      this.resolvingRequest.set(null);
    }
    this.resolveStartedOutside = false;
  }
}
