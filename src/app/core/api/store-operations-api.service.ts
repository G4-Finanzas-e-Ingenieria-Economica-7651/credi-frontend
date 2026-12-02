import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import {
  CollectionPendingSummary,
  CreatePaymentRequest,
  CreatePurchaseRequest,
  CutoffDetail,
  CutoffOverview,
  EarlySettlementRequest,
  InstallmentSimulationRequest,
  InstallmentSimulationResponse,
  PaymentReceipt,
  PurchaseRecord,
} from '../models/domain.models';
import { OfflineCacheService } from '../offline/offline-cache.service';
import { OfflineConnectivityService } from '../offline/offline-connectivity.service';

/**
 * API client for store credit operations: simulation, POS purchases, cutoffs, and collections.
 */
@Injectable({ providedIn: 'root' })
export class StoreOperationsApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly cache = inject(OfflineCacheService);
  private readonly connectivity = inject(OfflineConnectivityService);
  private readonly baseUrl = `${environment.apiUrl}/store`;

  /**
   * Simulates a French-method installment schedule using backend BigDecimal precision.
   *
   * @param payload Simulation input (clientId or overrideRate, amount, installments, purchaseDateTime).
   * @returns Observable of InstallmentSimulationResponse.
   */
  public simulateInstallments(
    payload: InstallmentSimulationRequest,
  ): Observable<InstallmentSimulationResponse> {
    return this.http.post<InstallmentSimulationResponse>(
      `${this.baseUrl}/simulations/installments`,
      payload,
    );
  }

  /**
   * Lists credit purchases registered in the store, optionally filtered by clientId.
   *
   * @param clientId Optional client UUID filter.
   * @returns Observable of PurchaseRecord array.
   */
  public listPurchases(clientId?: string): Observable<PurchaseRecord[]> {
    let params = new HttpParams();
    if (clientId) {
      params = params.set('clientId', clientId);
    }
    return this.cache.readThrough(
      this.cacheScope(),
      `purchases:${clientId ?? 'all'}`,
      this.http.get<PurchaseRecord[]>(`${this.baseUrl}/purchases`, { params }),
      this.connectivity,
    );
  }

  /**
   * Registers a credit purchase at point of sale (PAGO_UNICO or CUOTAS).
   *
   * @param payload Client, modality, installment count, and cart items.
   * @returns Observable of registered PurchaseRecord.
   */
  public createPurchase(payload: CreatePurchaseRequest): Observable<PurchaseRecord> {
    return this.http.post<PurchaseRecord>(`${this.baseUrl}/purchases`, payload);
  }

  /**
   * Lists generated cutoff payment statements for the specified or current cycle.
   *
   * @param cycle Optional ISO cutoff date/datetime filter.
   * @returns Observable of CutoffOverview.
   */
  public getCutoffs(cycle?: string): Observable<CutoffOverview> {
    let params = new HttpParams();
    if (cycle) {
      params = params.set('cycle', cycle);
    }
    return this.cache.readThrough(
      this.cacheScope(),
      `cutoffs:${cycle ?? 'latest'}`,
      this.http.get<CutoffOverview>(`${this.baseUrl}/cutoffs`, { params }),
      this.connectivity,
    );
  }

  /**
   * Triggers manual cutoff generation for the current or specified cycle/reference date.
   *
   * @param target Optional ISO reference date string or object specifying cycleDate / referenceDate.
   * @returns Observable of updated CutoffOverview.
   */
  public generateCutoffs(
    target?: string | { cycleDate?: string; referenceDate?: string },
  ): Observable<CutoffOverview> {
    let body: { cycleDate?: string; referenceDate?: string } = {};
    if (typeof target === 'string') {
      body = target ? { referenceDate: target } : {};
    } else if (target) {
      if (target.cycleDate) {
        body.cycleDate = target.cycleDate;
      }
      if (target.referenceDate) {
        body.referenceDate = target.referenceDate;
      }
    }
    return this.http.post<CutoffOverview>(`${this.baseUrl}/cutoffs/generate`, body);
  }

  /**
   * Fetches itemized purchase/installment detail and accrued late fees for a cutoff.
   *
   * @param cutoffId Cutoff UUID.
   * @returns Observable of CutoffDetail.
   */
  public getCutoffDetail(cutoffId: string): Observable<CutoffDetail> {
    return this.cache.readThrough(
      this.cacheScope(),
      `cutoff-detail:${cutoffId}`,
      this.http.get<CutoffDetail>(`${this.baseUrl}/cutoffs/${cutoffId}`),
      this.connectivity,
    );
  }

  /**
   * Fetches the oldest unpaid cutoff statement ready for collection in Screen 9.
   *
   * @param clientId Client UUID.
   * @param paymentDate Optional ISO date (YYYY-MM-DD) for evaluating overdue or early interest.
   * @returns Observable of CollectionPendingSummary.
   */
  public getPendingCollection(
    clientId: string,
    paymentDate?: string,
  ): Observable<CollectionPendingSummary> {
    let params = new HttpParams();
    const trimmedDate = paymentDate?.trim();
    if (trimmedDate) {
      params = params.set('paymentDate', trimmedDate);
    }
    const cacheKey = trimmedDate
      ? `pending-collection:${clientId}:${trimmedDate}`
      : `pending-collection:${clientId}`;
    return this.cache.readThrough(
      this.cacheScope(),
      cacheKey,
      this.http.get<CollectionPendingSummary>(`${this.baseUrl}/collections/client/${clientId}`, {
        params,
      }),
      this.connectivity,
    );
  }

  /**
   * Records a full payment applying Art. 1221 C.C. and Art. 1257 C.C. legal waterfall allocation.
   *
   * @param payload Cutoff UUID, amount received, payment method, and operation reference.
   * @returns Observable of PaymentReceipt.
   */
  public registerPayment(payload: CreatePaymentRequest): Observable<PaymentReceipt> {
    return this.http.post<PaymentReceipt>(`${this.baseUrl}/payments`, payload);
  }

  /**
   * Settles an unbilled purchase or upcoming cutoff ahead of due date at actual elapsed days.
   *
   * @param payload Early settlement target, amount, payment method, and optional evaluation date.
   * @returns Observable of PaymentReceipt.
   */
  public registerEarlySettlement(payload: EarlySettlementRequest): Observable<PaymentReceipt> {
    return this.http.post<PaymentReceipt>(`${this.baseUrl}/payments/early-settle`, payload);
  }

  private cacheScope(): string {
    return this.auth.user()?.storeId ?? this.auth.user()?.id ?? 'anon';
  }
}
