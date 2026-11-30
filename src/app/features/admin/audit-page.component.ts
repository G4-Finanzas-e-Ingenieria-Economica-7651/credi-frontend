import { JsonPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApiService } from '../../core/api/admin-api.service';
import { AuditLogEntry } from '../../core/models/domain.models';
import { extractErrorMessage, formatDateTimeDDMMYYYY } from '../../core/utils/format.util';
import { ShellLayoutComponent } from '../../shared/components/shell-layout/shell-layout.component';
import { UiStateComponent } from '../../shared/components/ui-state/ui-state.component';

/**
 * System Admin audit trail viewer (/admin/audit).
 */
@Component({
  selector: 'app-admin-audit-page',
  standalone: true,
  imports: [FormsModule, JsonPipe, ShellLayoutComponent, UiStateComponent],
  template: `
    <app-shell-layout pageTitle="Auditoría" contextSubtitle="Credi · Administrador del sistema">
      <div class="mb-5">
        <p class="text-xs font-medium text-emerald">Credi · Administrador del sistema</p>
        <h1 class="text-2xl font-extrabold text-ink tracking-tight">Bitácora de auditoría</h1>
        <p class="text-sm text-slate mt-1">
          Registro inmutable de accesos, cambios de condiciones, ventas a crédito y cobranzas.
        </p>
      </div>

      <div class="credi-card p-4 mb-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <input
          type="text"
          [ngModel]="actionFilter()"
          (ngModelChange)="actionFilter.set($event)"
          placeholder="Acción (ej. LOGIN, PAGO)"
          aria-label="Filtrar por acción"
          data-testid="audit-action-input"
          class="credi-input"
        />
        <input
          type="text"
          [ngModel]="entityFilter()"
          (ngModelChange)="entityFilter.set($event)"
          placeholder="Entidad (ej. compra, tienda)"
          aria-label="Filtrar por entidad"
          data-testid="audit-entity-input"
          class="credi-input"
        />
        <input
          type="date"
          [ngModel]="fromFilter()"
          (ngModelChange)="fromFilter.set($event)"
          aria-label="Fecha desde"
          data-testid="audit-from-input"
          class="credi-input tabular-nums"
        />
        <button
          type="button"
          (click)="loadAudit()"
          data-testid="audit-filter-btn"
          class="credi-btn-primary"
        >
          Consultar bitácora
        </button>
      </div>

      @if (state() === 'loading') {
        <app-ui-state mode="loading" title="Consultando auditoría..." testIdPrefix="audit-list" />
      } @else if (state() === 'error') {
        <app-ui-state
          mode="error"
          title="No se pudo consultar la bitácora"
          [message]="errorMessage()"
          testIdPrefix="audit-list"
          (action)="loadAudit()"
        />
      } @else if (entries().length === 0) {
        <app-ui-state
          mode="empty"
          title="Sin eventos de auditoría"
          message="No hay registros que coincidan con los filtros indicados."
          actionLabel="Limpiar filtros"
          testIdPrefix="audit-list"
          (action)="clearFilters()"
        />
      } @else {
        <div class="space-y-3" data-testid="audit-list">
          @for (entry of entries(); track entry.id) {
            <article class="credi-card p-4 space-y-2" [attr.data-testid]="'audit-row-' + entry.id">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="px-2.5 py-0.5 rounded-[6px] bg-emerald-soft text-emerald text-xs font-bold">
                    {{ entry.action }}
                  </span>
                  <span class="text-sm font-bold text-ink">{{ entry.entity }}</span>
                </div>
                <span class="text-xs text-muted tabular-nums">{{ formatDateTime(entry.timestamp) }}</span>
              </div>

              <p class="text-xs text-slate">
                Usuario: <span class="font-semibold text-ink">{{ entry.userEmail || 'Sistema' }}</span>
                · Comercio: <span class="font-semibold text-ink">{{ entry.storeName || 'Plataforma' }}</span>
              </p>

              @if (entry.detail) {
                <pre
                  tabindex="0"
                  role="region"
                  aria-label="Detalle JSON de auditoria"
                  class="text-[11px] font-mono bg-paper border border-border rounded-[8px] p-2.5 overflow-x-auto text-slate"
                >{{ entry.detail | json }}</pre>
              }
            </article>
          }
        </div>
      }
    </app-shell-layout>
  `,
})
export class AdminAuditPageComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);

  /** Loaded audit log entries. */
  public readonly entries = signal<AuditLogEntry[]>([]);

  /** Action filter input value. */
  public readonly actionFilter = signal('');

  /** Entity filter input value. */
  public readonly entityFilter = signal('');

  /** Start date filter value. */
  public readonly fromFilter = signal('');

  /** View state. */
  public readonly state = signal<'loading' | 'ready' | 'error'>('loading');

  /** Error detail text. */
  public readonly errorMessage = signal('');

  /**
   * Loads audit trail entries on page initialization.
   */
  public ngOnInit(): void {
    this.loadAudit();
  }

  /**
   * Queries GET /api/admin/audit using the current filter fields.
   */
  public loadAudit(): void {
    this.state.set('loading');
    this.adminApi
      .listAuditLogs({
        action: this.actionFilter() || undefined,
        entity: this.entityFilter() || undefined,
        from: this.fromFilter() || undefined,
      })
      .subscribe({
        next: (rows) => {
          this.entries.set(rows);
          this.state.set('ready');
        },
        error: (err: unknown) => {
          this.errorMessage.set(extractErrorMessage(err, 'Error al leer el historial de auditoría.'));
          this.state.set('error');
        },
      });
  }

  /**
   * Clears audit filters and reloads latest entries.
   */
  public clearFilters(): void {
    this.actionFilter.set('');
    this.entityFilter.set('');
    this.fromFilter.set('');
    this.loadAudit();
  }

  /**
   * Formats ISO timestamp into DD/MM/YYYY HH:mm.
   *
   * @param isoValue ISO datetime string.
   * @returns Formatted timestamp.
   */
  public formatDateTime(isoValue: string): string {
    return formatDateTimeDDMMYYYY(isoValue);
  }
}
