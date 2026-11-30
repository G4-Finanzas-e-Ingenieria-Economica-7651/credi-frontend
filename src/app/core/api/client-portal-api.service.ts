import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import {
  ClientAccountView,
  ClientPaymentRecord,
  ClientPurchaseItem,
} from '../models/domain.models';
import { OfflineCacheService } from '../offline/offline-cache.service';
import { OfflineConnectivityService } from '../offline/offline-connectivity.service';

/**
 * API client for the neighborhood client self-service portal (/api/client/me/**).
 */
@Injectable({ providedIn: 'root' })
export class ClientPortalApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly cache = inject(OfflineCacheService);
  private readonly connectivity = inject(OfflineConnectivityService);
  private readonly baseUrl = `${environment.apiUrl}/client/me`;

  /**
   * Fetches the authenticated client's consolidated account dashboard (Screen 10) with offline cache.
   *
   * @param page Zero-based purchases page index.
   * @param size Page size for purchases list.
   * @returns Observable of ClientAccountView.
   */
  public getMyAccount(page = 0, size = 20): Observable<ClientAccountView> {
    const params = new HttpParams()
      .set('page', String(page))
      .set('size', String(size));
    const cacheKey = page === 0 && size === 20 ? 'client-account' : `client-account:${page}:${size}`;
    return this.cache.readThrough(
      this.cacheScope(),
      cacheKey,
      this.http.get<ClientAccountView>(`${this.baseUrl}/account`, { params }),
      this.connectivity,
    );
  }

  /**
   * Fetches the authenticated client's credit purchases and installment schedules with offline cache.
   *
   * @returns Observable of ClientPurchaseItem array.
   */
  public getMyPurchases(): Observable<ClientPurchaseItem[]> {
    return this.cache.readThrough(
      this.cacheScope(),
      'client-purchases',
      this.http.get<ClientPurchaseItem[]>(`${this.baseUrl}/purchases`),
      this.connectivity,
    );
  }

  /**
   * Fetches the authenticated client's completed payment receipts and allocations with offline cache.
   *
   * @returns Observable of ClientPaymentRecord array.
   */
  public getMyPayments(): Observable<ClientPaymentRecord[]> {
    return this.cache.readThrough(
      this.cacheScope(),
      'client-payments',
      this.http.get<ClientPaymentRecord[]>(`${this.baseUrl}/payments`),
      this.connectivity,
    );
  }

  private cacheScope(): string {
    return this.auth.user()?.clientId ?? this.auth.user()?.id ?? 'client-anon';
  }
}
