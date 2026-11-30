import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminApiService } from '../../core/api/admin-api.service';
import { CurrencyCode, RateCap, RateKind } from '../../core/models/domain.models';
import {
  extractErrorMessage,
  formatDateDDMMYYYY,
  formatRatePercent,
  toDecimalRate,
} from '../../core/utils/format.util';
import { FieldHelpComponent } from '../../shared/components/field-help/field-help.component';
import { OutlineIconComponent } from '../../shared/components/outline-icon/outline-icon.component';
import { ShellLayoutComponent } from '../../shared/components/shell-layout/shell-layout.component';
import { UiStateComponent } from '../../shared/components/ui-state/ui-state.component';

/**
 * System Admin BCRP rate cap versioning screen (/admin/rate-caps).
 */
@Component({
  selector: 'app-admin-rate-caps-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    OutlineIconComponent,
    ShellLayoutComponent,
    FieldHelpComponent,
    UiStateComponent,
  ],
  template: `
    <app-shell-layout pageTitle="Topes BCRP" contextSubtitle="Credi · Administrador del sistema">
      <div class="mb-5">
        <p class="text-xs font-medium text-emerald">Credi · Administrador del sistema</p>
        <h1 class="text-2xl font-extrabold text-ink tracking-tight">Topes de tasa BCRP</h1>
        <p class="text-sm text-slate mt-1">
          Límites máximos regulatorios (Circular 0008-2021-BCRP) aplicados al registrar condiciones crediticias.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- Historical & Active Caps List -->
        <section class="lg:col-span-7 space-y-3">
          @if (state() === 'loading') {
            <app-ui-state mode="loading" title="Cargando topes BCRP..." testIdPrefix="rate-caps-list" />
          } @else if (state() === 'error') {
            <app-ui-state
              mode="error"
              title="No se pudieron consultar los topes BCRP"
              [message]="errorMessage()"
              testIdPrefix="rate-caps-list"
              (action)="loadRateCaps()"
            />
          } @else if (rateCaps().length === 0) {
            <app-ui-state
              mode="empty"
              title="Sin topes configurados"
              message="Registra el primer tope vigente de tasa compensatoria o moratoria."
              testIdPrefix="rate-caps-list"
            />
          } @else {
            <div class="space-y-3" data-testid="rate-caps-list">
              @for (cap of rateCaps(); track cap.id) {
                <article class="credi-card p-4 space-y-2" [attr.data-testid]="'rate-cap-card-' + cap.currency + '-' + cap.rateKind">
                  <div class="flex items-start justify-between gap-3">
                    <div>
                      <p class="text-sm font-bold text-ink">
                        {{ cap.currency }} · {{ cap.rateKind === 'COMPENSATORIA' ? 'Tasa compensatoria' : 'Tasa moratoria' }}
                      </p>
                      <p class="text-xs text-slate mt-0.5">{{ cap.source }}</p>
                    </div>
                    <span class="px-2.5 py-1 rounded-[6px] bg-emerald-soft text-emerald text-sm font-extrabold tabular-nums">
                      {{ formatPercent(cap.maxRateDecimal) }}
                    </span>
                  </div>
                  <div class="text-xs text-muted tabular-nums flex flex-wrap items-center gap-3 pt-1 border-t border-border">
                    <span>Desde: {{ formatDate(cap.validFrom) }}</span>
                    <span>Hasta: {{ cap.validTo ? formatDate(cap.validTo) : 'Vigente indefinido' }}</span>
                  </div>
                </article>
              }
            </div>
          }
        </section>

        <!-- New BCRP Cap Form -->
        <section class="lg:col-span-5 credi-card p-5 space-y-4">
          <div>
            <h2 class="text-lg font-extrabold text-ink">Publicar nueva versión de tope</h2>
            <p class="text-xs text-slate mt-0.5">Ingresa la tasa anual máxima en porcentaje (%).</p>
          </div>

          @if (createdSuccess()) {
            <div
              data-testid="rate-cap-created-banner"
              class="rounded-[10px] border border-emerald-ring bg-emerald-soft p-3 flex items-center gap-2 text-xs font-semibold text-emerald"
            >
              <app-outline-icon name="done" [size]="17"></app-outline-icon>
              <span>Tope BCRP publicado correctamente.</span>
            </div>
          }

          @if (formError()) {
            <div
              role="alert"
              data-testid="rate-cap-form-error"
              class="rounded-[10px] border border-danger-border bg-danger-bg p-3 text-xs font-medium text-danger"
            >
              {{ formError() }}
            </div>
          }

          <form [formGroup]="capForm" (ngSubmit)="submitRateCap()" class="space-y-3.5" novalidate>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="cap-currency" class="text-sm font-semibold text-ink">Moneda</label>
                  <app-field-help
                    title="Moneda"
                    description="Moneda a la que aplica el tope máximo publicado por el BCRP."
                    fieldKey="cap-currency"
                  />
                </div>
                <select id="cap-currency" formControlName="currency" data-testid="cap-currency-select" class="credi-input">
                  <option value="PEN">PEN (Soles)</option>
                  <option value="USD">USD (Dólares)</option>
                </select>
              </div>

              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="cap-kind" class="text-sm font-semibold text-ink">Tipo</label>
                  <app-field-help
                    title="Tipo de tasa"
                    description="Compensatoria máxima o moratoria (15 % de la compensatoria máxima)."
                    fieldKey="cap-kind"
                  />
                </div>
                <select id="cap-kind" formControlName="rateKind" data-testid="cap-kind-select" class="credi-input">
                  <option value="COMPENSATORIA">Compensatoria</option>
                  <option value="MORATORIA">Moratoria</option>
                </select>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between mb-1">
                <label for="cap-percent" class="text-sm font-semibold text-ink">Tope máximo anual (%)</label>
                <app-field-help
                  title="Tope máximo anual"
                  description="Porcentaje efectivo anual límite (por ejemplo, 114.68 % para PEN compensatoria)."
                  fieldKey="cap-percent"
                />
              </div>
              <input
                id="cap-percent"
                type="number"
                step="0.01"
                min="0"
                formControlName="maxPercent"
                placeholder="114.68"
                data-testid="cap-percent-input"
                class="credi-input tabular-nums"
              />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label for="cap-from" class="block text-sm font-semibold text-ink mb-1">Vigente desde</label>
                <input id="cap-from" type="date" formControlName="validFrom" data-testid="cap-from-input" class="credi-input tabular-nums" />
              </div>
              <div>
                <label for="cap-to" class="block text-sm font-semibold text-ink mb-1">Vigente hasta</label>
                <input id="cap-to" type="date" formControlName="validTo" data-testid="cap-to-input" class="credi-input tabular-nums" />
              </div>
            </div>

            <div>
              <label for="cap-source" class="block text-sm font-semibold text-ink mb-1">Fuente normativa</label>
              <input
                id="cap-source"
                type="text"
                formControlName="source"
                placeholder="Circular 0008-2021-BCRP"
                data-testid="cap-source-input"
                class="credi-input"
              />
            </div>

            <button
              type="submit"
              [disabled]="saving()"
              data-testid="cap-submit-btn"
              class="credi-btn-primary w-full"
            >
              {{ saving() ? 'Guardando...' : 'Guardar tope BCRP' }}
            </button>
          </form>
        </section>
      </div>
    </app-shell-layout>
  `,
})
export class AdminRateCapsPageComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly fb = inject(FormBuilder);

  /** Loaded rate cap versions. */
  public readonly rateCaps = signal<RateCap[]>([]);

  /** Loading state. */
  public readonly state = signal<'loading' | 'ready' | 'error'>('loading');

  /** Load error detail. */
  public readonly errorMessage = signal('');

  /** Form submission state. */
  public readonly saving = signal(false);

  /** Form error banner. */
  public readonly formError = signal<string | null>(null);

  /** Success banner flag. */
  public readonly createdSuccess = signal(false);

  /** Reactive rate cap creation form. */
  public readonly capForm = this.fb.nonNullable.group({
    currency: ['PEN' as CurrencyCode, [Validators.required]],
    rateKind: ['COMPENSATORIA' as RateKind, [Validators.required]],
    maxPercent: [114.68, [Validators.required, Validators.min(0.01)]],
    validFrom: ['', [Validators.required]],
    validTo: [''],
    source: ['Circular 0008-2021-BCRP', [Validators.required]],
  });

  /**
   * Loads existing rate cap records on initialization.
   */
  public ngOnInit(): void {
    this.loadRateCaps();
  }

  /**
   * Fetches all rate caps from GET /api/admin/rate-caps.
   */
  public loadRateCaps(): void {
    this.state.set('loading');
    this.adminApi.listRateCaps().subscribe({
      next: (caps) => {
        this.rateCaps.set(caps);
        this.state.set('ready');
      },
      error: (err: unknown) => {
        this.errorMessage.set(extractErrorMessage(err, 'No se pudieron cargar los topes BCRP.'));
        this.state.set('error');
      },
    });
  }

  /**
   * Submits a new BCRP rate cap version to POST /api/admin/rate-caps.
   */
  public submitRateCap(): void {
    this.formError.set(null);
    this.createdSuccess.set(false);

    if (this.capForm.invalid) {
      this.formError.set('Completa todos los campos obligatorios del tope BCRP.');
      return;
    }

    const raw = this.capForm.getRawValue();
    this.saving.set(true);

    this.adminApi
      .createRateCap({
        currency: raw.currency,
        rateKind: raw.rateKind,
        maxRateDecimal: toDecimalRate(raw.maxPercent),
        validFrom: raw.validFrom,
        validTo: raw.validTo ? raw.validTo : null,
        source: raw.source.trim(),
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.createdSuccess.set(true);
          this.loadRateCaps();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.formError.set(extractErrorMessage(err, 'No se pudo publicar el tope BCRP.'));
        },
      });
  }

  /**
   * Formats a decimal rate as a 2-decimal percentage string.
   *
   * @param decimalRate Decimal fraction rate.
   * @returns Percentage string (e.g. '114.68 %').
   */
  public formatPercent(decimalRate: number): string {
    return formatRatePercent(decimalRate, 2);
  }

  /**
   * Formats ISO dates into DD/MM/YYYY.
   *
   * @param isoDate ISO date string.
   * @returns Formatted date string.
   */
  public formatDate(isoDate: string): string {
    return formatDateDDMMYYYY(isoDate);
  }
}
