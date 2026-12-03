import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StoreOperationsApiService } from '../../../core/api/store-operations-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { OperationalClockService } from '../../../core/clock/operational-clock.service';
import {
  CurrencyCode,
  CutoffClientEntry,
  CutoffDetail,
  CutoffOverview,
} from '../../../core/models/domain.models';
import {
  extractErrorMessage,
  formatCurrency,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  formatRatePercent,
} from '../../../core/utils/format.util';
import { PdfExportService } from '../../../core/utils/pdf-export.service';
import { buildCutoffWhatsAppMessage, buildWhatsAppUrl } from '../../../core/utils/whatsapp.util';
import { FieldHelpComponent } from '../../../shared/components/field-help/field-help.component';
import { OutlineIconComponent } from '../../../shared/components/outline-icon/outline-icon.component';
import { ShellLayoutComponent } from '../../../shared/components/shell-layout/shell-layout.component';
import { UiStateComponent } from '../../../shared/components/ui-state/ui-state.component';
import { formatShortDateDDMM } from '../../../shared/utils/ops-format.util';

/**
 * Screen 7: Store Monthly Cutoff Lists (Listas de pago al corte) matching Figure 7 and Table 27.
 */
@Component({
  selector: 'app-cutoffs-page',
  standalone: true,
  imports: [
    FormsModule,
    OutlineIconComponent,
    ShellLayoutComponent,
    FieldHelpComponent,
    UiStateComponent,
  ],
  template: `
    <app-shell-layout pageTitle="Listas al corte" [contextSubtitle]="storeName()">
      <div class="mb-5">
        <p class="text-xs font-medium text-emerald">{{ storeName() }}</p>
        <h1 class="text-2xl font-extrabold text-ink tracking-tight">Listas de pago al corte</h1>
      </div>

      @if (overviewState() === 'loading') {
        <app-ui-state mode="loading" title="Cargando listas al corte..." testIdPrefix="cutoffs-overview" />
      } @else if (overviewState() === 'error') {
        <app-ui-state
          mode="error"
          title="No se pudieron cargar las listas al corte"
          [message]="overviewError()"
          testIdPrefix="cutoffs-overview"
          (action)="loadCutoffs(selectedCycle() || undefined)"
        />
      } @else if (overview(); as data) {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Left Master Column: Cycle Filter + Metrics + Client Cutoff Rows -->
          <section class="lg:col-span-5 space-y-4">
            <div class="credi-card p-5 space-y-4">
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="cutoffs-cycle" class="text-sm font-bold text-ink">Corte</label>
                  <app-field-help
                    title="Ciclo de corte"
                    description="Lista de pago consolidada generada al cierre de corte del cliente. Puedes consultar ciclos anteriores o generar manualmente las listas del ciclo vigente."
                    fieldKey="cutoffs-cycle"
                  />
                </div>

                <select
                  id="cutoffs-cycle"
                  [ngModel]="selectedCycle()"
                  (ngModelChange)="onCycleChange($event)"
                  data-testid="cutoffs-cycle-select"
                  class="credi-input w-full min-w-0 pr-8 font-semibold tabular-nums"
                >
                  @for (cycle of cycleOptions(); track cycle) {
                    <option [value]="cycle">{{ formatCycleLabel(cycle, data) }}</option>
                  }
                </select>

                <p class="text-xs text-muted mt-1.5 tabular-nums">
                  Generadas para el corte {{ formatDateTime(data.cycleDateTime) }}.
                </p>
              </div>

              <button
                type="button"
                (click)="generateCutoffs()"
                [disabled]="generating()"
                data-testid="cutoffs-generate-btn"
                class="credi-btn-secondary w-full"
              >
                <app-outline-icon name="calendar" [size]="17"></app-outline-icon>
                <span>{{ generateButtonLabel() }}</span>
              </button>

              @if (generateFeedback()) {
                <div
                  data-testid="cutoffs-generate-banner"
                  class="rounded-[10px] border border-emerald-ring bg-emerald-soft p-3 flex items-center gap-2 text-xs font-semibold text-emerald"
                >
                  <app-outline-icon name="done" [size]="16"></app-outline-icon>
                  <span>{{ generateFeedback() }}</span>
                </div>
              }

              @if (generateError()) {
                <div
                  role="alert"
                  data-testid="cutoffs-generate-error"
                  class="rounded-[10px] border border-danger-border bg-danger-bg p-3 flex items-start gap-2 text-xs font-medium text-danger"
                >
                  <app-outline-icon name="warning" [size]="16" class="shrink-0 mt-0.5"></app-outline-icon>
                  <span>{{ generateError() }}</span>
                </div>
              }

              <!-- KPI Tiles -->
              <div class="grid grid-cols-2 gap-3">
                <div class="rounded-[10px] border border-border bg-paper p-3.5">
                  <p class="text-xs font-medium text-muted">Listas</p>
                  <p
                    data-testid="cutoffs-count"
                    class="text-2xl font-extrabold text-ink tabular-nums mt-0.5"
                  >
                    {{ data.generatedListsCount }}
                  </p>
                </div>
                <div class="rounded-[10px] border border-border bg-paper p-3.5">
                  <p class="text-xs font-medium text-muted">Por cobrar</p>
                  <p
                    data-testid="cutoffs-total-receivable"
                    class="text-2xl font-extrabold text-ink tabular-nums mt-0.5"
                  >
                    {{ formatMoney(data.totalReceivable, data.currency) }}
                  </p>
                </div>
              </div>
            </div>

            <!-- Client Cutoffs List -->
            @if (data.clients.length === 0) {
              <app-ui-state
                mode="empty"
                title="Sin listas en este corte"
                message="Aún no hay compras o cuotas exigibles cerradas para este ciclo. Pulsa Generar listas del corte si corresponde al cierre actual."
                actionLabel="Generar listas del corte"
                testIdPrefix="cutoffs-list"
                (action)="generateCutoffs()"
              />
            } @else {
              <div class="credi-card overflow-hidden divide-y divide-border" data-testid="cutoffs-client-list">
                @for (entry of data.clients; track entry.clientId + '-' + (entry.cutoffId || 'none')) {
                  <button
                    type="button"
                    (click)="selectCutoffEntry(entry)"
                    [attr.data-testid]="'cutoff-row-' + entry.clientCode"
                    class="w-full min-h-[64px] px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-gray-50"
                    [class.bg-emerald-soft]="isSelected(entry)"
                  >
                    <div class="min-w-0">
                      <p class="text-sm font-bold text-ink truncate">{{ entry.clientName }}</p>
                      <p class="text-xs text-slate tabular-nums mt-0.5 truncate">
                        {{ entry.clientCode }} · {{ entrySubtitle(entry) }}
                        @if (isSelected(entry)) {
                          · <span class="text-emerald font-semibold">seleccionado</span>
                        }
                      </p>
                    </div>
                    <span class="text-sm font-extrabold text-ink tabular-nums shrink-0">
                      {{ formatMoney(entry.totalDue, data.currency) }}
                    </span>
                  </button>
                }
              </div>
            }
          </section>

          <!-- Right Detail Column: Itemized Cutoff Statement + PDF / WhatsApp -->
          <section class="lg:col-span-7">
            @if (detailState() === 'loading') {
              <app-ui-state mode="loading" title="Cargando detalle de lista al corte..." testIdPrefix="cutoffs-detail" />
            } @else if (detailState() === 'error') {
              <app-ui-state
                mode="error"
                title="No se pudo cargar el detalle de la lista"
                [message]="detailError()"
                testIdPrefix="cutoffs-detail"
                (action)="reloadSelectedDetail()"
              />
            } @else if (selectedDetail(); as detail) {
              <article class="credi-card p-5 space-y-4" data-testid="cutoff-detail-card">
                <!-- Header -->
                <div class="space-y-1.5 pb-3 border-b border-border">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <p class="text-xs font-semibold text-muted tabular-nums">
                      Lista de pago · {{ detail.clientCode }}
                    </p>
                    <span
                      data-testid="cutoff-detail-status"
                      class="px-2.5 py-0.5 rounded-[6px] text-xs font-bold"
                      [class.bg-emerald-soft]="detail.status === 'PAGADO'"
                      [class.text-emerald]="detail.status === 'PAGADO'"
                      [class.bg-danger-bg]="detail.status === 'VENCIDO'"
                      [class.text-danger]="detail.status === 'VENCIDO'"
                      [class.bg-grace-bg]="detail.status === 'GENERADO'"
                      [class.text-grace-text]="detail.status === 'GENERADO'"
                    >
                      {{ detailStatusLabel(detail.status) }}
                    </span>
                  </div>

                  <h2 class="text-xl font-extrabold text-ink" data-testid="cutoff-detail-client">
                    {{ detail.clientName }}
                  </h2>

                  <p class="text-xs text-slate tabular-nums" data-testid="cutoff-detail-rates">
                    Corte {{ formatDate(detail.cutoffDateTime) }} · pagar hasta el
                    {{ formatDate(detail.paymentDueDate) }} · TEA
                    {{ formatRate(detail.compAnnualRateDecimal, 2) }} · mora TEA
                    {{ formatRate(detail.moraAnnualRateDecimal, 2) }}
                  </p>
                </div>

                <!-- Itemized Lines -->
                <div class="space-y-2.5" data-testid="cutoff-detail-items">
                  @for (item of detail.items; track item.ticketCode + '-' + $index) {
                    <div
                      [attr.data-testid]="'cutoff-item-' + item.ticketCode"
                      class="rounded-[10px] border border-border bg-white p-3.5 space-y-1"
                    >
                      <div class="flex items-start justify-between gap-2">
                        <p class="text-sm font-bold text-ink tabular-nums">
                          {{ formatDate(item.purchaseDate) }} · {{ item.ticketCode }}
                        </p>
                        <p class="text-sm font-extrabold text-ink tabular-nums shrink-0">
                          {{ formatMoney(item.total, detail.currency) }}
                        </p>
                      </div>
                      <p class="text-xs text-slate">
                        {{ item.description }} · {{ item.modalityLabel }}
                      </p>
                      <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted tabular-nums pt-0.5">
                        <span>
                          Capital {{ item.principal.toFixed(2) }} · interés {{ item.interest.toFixed(2) }}
                          @if (item.elapsedDays !== null) {
                            ({{ item.elapsedDays }} días)
                          }
                        </span>
                        <span>Total {{ item.total.toFixed(2) }}</span>
                      </div>
                    </div>
                  }

                  @if ((detail.overdueCompensatoryInterest ?? 0) > 0) {
                    <div
                      data-testid="cutoff-detail-overdue-comp"
                      class="rounded-[10px] border border-dashed border-gray-300 bg-paper p-3.5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p class="text-sm font-bold text-ink">Interés compensatorio por atraso</p>
                        <p class="text-xs text-muted tabular-nums mt-0.5">
                          Devengado después del {{ formatDate(detail.paymentDueDate) }} hasta la fecha de evaluación.
                        </p>
                      </div>
                      <p class="text-sm font-extrabold text-comp-blue tabular-nums shrink-0">
                        {{ formatMoney(detail.overdueCompensatoryInterest ?? 0, detail.currency) }}
                      </p>
                    </div>
                  }

                  <!-- Dashed Late Fee Item -->
                  <div
                    data-testid="cutoff-detail-mora"
                    class="rounded-[10px] border border-dashed border-gray-300 bg-paper p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p class="text-sm font-bold text-ink">Intereses por mora</p>
                      <p class="text-xs text-muted tabular-nums mt-0.5">
                        Ítem aparte si paga después del {{ formatDate(detail.paymentDueDate) }}.
                      </p>
                    </div>
                    <p
                      class="text-sm font-extrabold tabular-nums shrink-0"
                      [class.text-danger]="detail.lateFeeInterest > 0"
                      [class.text-ink]="detail.lateFeeInterest <= 0"
                    >
                      {{ formatMoney(detail.lateFeeInterest, detail.currency) }}
                    </p>
                  </div>
                </div>

                <!-- Total Payable -->
                <div class="pt-3 border-t border-border flex items-center justify-between gap-3">
                  <span class="text-base font-bold text-ink">Total a pagar</span>
                  <span
                    data-testid="cutoff-detail-total"
                    class="text-xl font-extrabold text-ink tabular-nums"
                  >
                    {{ formatMoney(detail.totalPayable, detail.currency) }}
                  </span>
                </div>

                <!-- Export & WhatsApp Actions -->
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    (click)="downloadPdf(detail)"
                    data-testid="cutoffs-pdf-btn"
                    class="credi-btn-secondary w-full"
                  >
                    <app-outline-icon name="pdf" [size]="17"></app-outline-icon>
                    <span>Descargar PDF</span>
                  </button>

                  <a
                    [href]="whatsappUrl(detail)"
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="cutoffs-whatsapp-btn"
                    class="credi-btn-primary w-full"
                  >
                    <app-outline-icon name="comment" [size]="17"></app-outline-icon>
                    <span>Enviar WhatsApp</span>
                  </a>
                </div>
              </article>
            } @else {
              <app-ui-state
                mode="empty"
                title="Selecciona una lista de pago"
                message="Elige un cliente de la lista para revisar el detalle de compras, intereses, mora y opciones de exportación."
                testIdPrefix="cutoffs-detail"
              />
            }
          </section>
        </div>
      }
    </app-shell-layout>
  `,
})
export class CutoffsPageComponent implements OnInit {
  private readonly opsApi = inject(StoreOperationsApiService);
  private readonly authService = inject(AuthService);
  private readonly operationalClock = inject(OperationalClockService);
  private readonly pdfExport = inject(PdfExportService);

  /** Loaded cutoff cycle overview. */
  public readonly overview = signal<CutoffOverview | null>(null);

  /** Currently selected cycle ISO value. */
  public readonly selectedCycle = signal<string>('');

  /** Currently selected cutoff UUID for the detail panel. */
  public readonly selectedCutoffId = signal<string | null>(null);

  /** Loaded detail for the selected cutoff statement. */
  public readonly selectedDetail = signal<CutoffDetail | null>(null);

  /** Overview loading state. */
  public readonly overviewState = signal<'loading' | 'ready' | 'error'>('loading');

  /** Overview error text. */
  public readonly overviewError = signal('');

  /** Detail loading state. */
  public readonly detailState = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');

  /** Detail error text. */
  public readonly detailError = signal('');

  /** Cutoff generation in-progress flag. */
  public readonly generating = signal(false);

  /** Feedback message after manual cutoff generation. */
  public readonly generateFeedback = signal<string | null>(null);

  /** Error banner after manual cutoff generation. */
  public readonly generateError = signal<string | null>(null);

  /** Cycle selector options normalized from overview.availableCycles, excluding future dates and deduplicating by calendar date. */
  public readonly cycleOptions = computed<string[]>(() => {
    const data = this.overview();
    if (!data) {
      return [];
    }
    const opDate = this.operationalClock.operationalDate();
    const rawList = [...(data.availableCycles ?? [])];
    if (data.cycleDateTime && !rawList.includes(data.cycleDateTime)) {
      rawList.unshift(data.cycleDateTime);
    }

    const byDate = new Map<string, string>();
    for (const cycle of rawList) {
      if (!cycle) {
        continue;
      }
      const cycleDate = cycle.slice(0, 10);
      if (opDate && cycleDate && cycleDate > opDate) {
        continue;
      }
      const existing = byDate.get(cycleDate);
      if (
        !existing ||
        cycle === data.cycleDateTime ||
        (existing !== data.cycleDateTime && cycle.length > existing.length)
      ) {
        byDate.set(cycleDate, cycle);
      }
    }
    return Array.from(byDate.values());
  });

  /**
   * Loads the store's cutoff overview on initialization.
   */
  public ngOnInit(): void {
    this.loadCutoffs();
  }

  /**
   * Returns authenticated store commercial name.
   *
   * @returns Store commercial name.
   */
  public storeName(): string {
    return this.authService.user()?.storeName || 'Mi tienda';
  }

  /**
   * Queries GET /api/store/cutoffs for an optional cycle timestamp and loads the first client's detail.
   *
   * @param cycle Optional ISO cycle filter.
   */
  public loadCutoffs(cycle?: string): void {
    this.overviewState.set('loading');
    this.overviewError.set('');

    this.opsApi.getCutoffs(cycle).subscribe({
      next: (data) => {
        this.overview.set(data);
        this.selectedCycle.set(this.resolveCycleSelection(cycle, data.cycleDateTime));
        this.overviewState.set('ready');

        const firstWithId = data.clients.find((c) => Boolean(c.cutoffId));
        if (firstWithId?.cutoffId) {
          this.loadCutoffDetail(firstWithId.cutoffId);
        } else {
          this.selectedCutoffId.set(null);
          this.selectedDetail.set(null);
          this.detailState.set('idle');
        }
      },
      error: (err: unknown) => {
        this.overviewError.set(
          extractErrorMessage(err, 'No se pudieron consultar las listas de pago al corte.'),
        );
        this.overviewState.set('error');
      },
    });
  }

  /**
   * Reloads cutoff lists when the user chooses a different cycle from the dropdown.
   *
   * @param cycle Selected cycle ISO string.
   */
  public onCycleChange(cycle: string): void {
    if (!this.cycleOptions().includes(cycle)) {
      return;
    }
    this.selectedCycle.set(cycle);
    this.generateFeedback.set(null);
    this.generateError.set(null);
    this.loadCutoffs(cycle);
  }

  /** Resolves an API cycle or date to a value currently rendered by the selector. */
  private resolveCycleSelection(preferred?: string, fallback?: string): string {
    const options = this.cycleOptions();
    for (const cycle of [preferred, fallback]) {
      if (!cycle) {
        continue;
      }
      const match = options.find((option) => option === cycle)
        ?? options.find((option) => option.slice(0, 10) === cycle.slice(0, 10));
      if (match) {
        return match;
      }
    }
    return options[0] ?? '';
  }

  /**
   * Returns a cycle-specific label for the cutoff generation/refresh button.
   *
   * @returns Button label clarifying the selected cycle date.
   */
  public generateButtonLabel(): string {
    if (this.generating()) {
      return 'Actualizando listas...';
    }
    const cycle = this.selectedCycle();
    if (cycle) {
      return `Actualizar corte del ${this.formatDate(cycle)}`;
    }
    return 'Generar listas del corte';
  }

  /**
   * Triggers POST /api/store/cutoffs/generate for the selected cycle and refreshes overview/detail.
   */
  public generateCutoffs(): void {
    this.generating.set(true);
    this.generateFeedback.set(null);
    this.generateError.set(null);

    const rawCycle = this.selectedCycle();
    const cycleDate = rawCycle ? rawCycle.slice(0, 10) : undefined;

    this.opsApi.generateCutoffs({ cycleDate }).subscribe({
      next: (data) => {
        this.generating.set(false);
        this.overview.set(data);
        const resolvedCycle = this.resolveCycleSelection(data.cycleDateTime, rawCycle);
        this.selectedCycle.set(resolvedCycle);
        this.generateFeedback.set(
          resolvedCycle
            ? `Listas actualizadas para el corte ${this.formatDate(resolvedCycle)}: ${data.generatedListsCount} listas registradas.`
            : `Listas actualizadas: ${data.generatedListsCount} listas registradas en el ciclo.`,
        );

        const firstWithId = data.clients.find((c) => Boolean(c.cutoffId));
        if (firstWithId?.cutoffId) {
          this.loadCutoffDetail(firstWithId.cutoffId);
        } else {
          this.selectedCutoffId.set(null);
          this.selectedDetail.set(null);
          this.detailState.set('idle');
        }
      },
      error: (err: unknown) => {
        this.generating.set(false);
        this.generateError.set(
          extractErrorMessage(err, 'No se pudieron generar las listas del corte.'),
        );
      },
    });
  }

  /**
   * Selects a client row from the cutoff overview and fetches its full statement detail.
   *
   * @param entry CutoffClientEntry row clicked by the user.
   */
  public selectCutoffEntry(entry: CutoffClientEntry): void {
    if (!entry.cutoffId) {
      this.selectedCutoffId.set(null);
      this.selectedDetail.set(null);
      this.detailState.set('idle');
      return;
    }
    this.loadCutoffDetail(entry.cutoffId);
  }

  /**
   * Retries loading the currently selected cutoff detail.
   */
  public reloadSelectedDetail(): void {
    const id = this.selectedCutoffId();
    if (id) {
      this.loadCutoffDetail(id);
    }
  }

  /**
   * Exports the currently viewed cutoff statement as a formal paper-ledger PDF.
   *
   * @param detail CutoffDetail record.
   */
  public downloadPdf(detail: CutoffDetail): void {
    this.pdfExport.exportCutoffStatement(detail);
  }

  /**
   * Builds a prefilled WhatsApp click-to-chat URL for the cutoff statement.
   *
   * @param detail CutoffDetail record.
   * @returns Encoded https://wa.me URL.
   */
  public whatsappUrl(detail: CutoffDetail): string {
    return buildWhatsAppUrl(detail.clientPhone, buildCutoffWhatsAppMessage(detail));
  }

  /**
   * Checks whether a list entry matches the currently displayed cutoff detail.
   *
   * @param entry CutoffClientEntry row.
   * @returns True if currently selected.
   */
  public isSelected(entry: CutoffClientEntry): boolean {
    return Boolean(entry.cutoffId && this.selectedCutoffId() === entry.cutoffId);
  }

  /**
   * Builds the concise status subtitle line for a client cutoff entry.
   *
   * @param entry CutoffClientEntry row.
   * @returns Descriptive Spanish status text.
   */
  public entrySubtitle(entry: CutoffClientEntry): string {
    if (entry.status === 'BLOQUEADO' || entry.healthStatus === 'BLOQUEADO') {
      return `Bloqueado · vencida ${formatShortDateDDMM(entry.dueDate)}`;
    }
    if (entry.status === 'PAGADO') {
      return 'Pagado';
    }
    if (entry.healthStatus === 'CON_ATRASO' || entry.status === 'VENCIDO') {
      return 'Con atraso';
    }
    return 'Al día';
  }

  /**
   * Formats a cycle ISO option into compact Peruvian date/time text without clipping.
   *
   * @param cycle Cycle ISO string.
   * @param overview Current overview payload for matching payment due date and list count.
   * @returns Formatted dropdown option label.
   */
  public formatCycleLabel(cycle: string, overview: CutoffOverview): string {
    if (overview.generatedListsCount > 0 && cycle === overview.cycleDateTime && overview.paymentDueDate) {
      return `${formatDateDDMMYYYY(cycle)} · pago ${formatShortDateDDMM(overview.paymentDueDate)}`;
    }
    return formatDateTimeDDMMYYYY(cycle);
  }

  /**
   * Translates cutoff status codes into readable Spanish badge text.
   *
   * @param status CutoffStatus enum.
   * @returns Badge string.
   */
  public detailStatusLabel(status: CutoffDetail['status']): string {
    switch (status) {
      case 'PAGADO':
        return 'Pagado';
      case 'VENCIDO':
        return 'Vencido';
      case 'GENERADO':
        return 'Generado';
    }
  }

  /**
   * Formats monetary amounts using Credi currency conventions.
   *
   * @param amount Monetary amount.
   * @param currency Currency code ('PEN' | 'USD').
   * @returns Formatted currency string.
   */
  public formatMoney(amount: number, currency: CurrencyCode = 'PEN'): string {
    return formatCurrency(amount, currency);
  }

  /**
   * Formats decimal rates as percentage strings.
   *
   * @param decimalRate Decimal fraction rate.
   * @param decimals Precision digits.
   * @returns Formatted percentage text.
   */
  public formatRate(decimalRate: number, decimals: number): string {
    return formatRatePercent(decimalRate, decimals);
  }

  /**
   * Formats ISO dates into DD/MM/YYYY.
   *
   * @param isoValue ISO date or timestamp string.
   * @returns Peruvian date string.
   */
  public formatDate(isoValue: string): string {
    return formatDateDDMMYYYY(isoValue);
  }

  /**
   * Formats ISO datetimes into DD/MM/YYYY HH:mm.
   *
   * @param isoValue ISO timestamp string.
   * @returns Formatted date and time string.
   */
  public formatDateTime(isoValue: string): string {
    return formatDateTimeDDMMYYYY(isoValue);
  }

  private loadCutoffDetail(cutoffId: string): void {
    this.selectedCutoffId.set(cutoffId);
    this.detailState.set('loading');
    this.detailError.set('');

    this.opsApi.getCutoffDetail(cutoffId).subscribe({
      next: (detail) => {
        this.selectedDetail.set(detail);
        this.detailState.set('ready');
      },
      error: (err: unknown) => {
        this.detailError.set(
          extractErrorMessage(err, 'No se pudo obtener el detalle de la lista seleccionada.'),
        );
        this.detailState.set('error');
      },
    });
  }
}
