import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import {
  ActiveRateCapSummary,
  AdminUserSummary,
  AuditLogEntry,
  CreateRateCapRequest,
  CreateStoreRequest,
  CreateStoreResponse,
  CurrencyCode,
  RateCap,
  ResetPasswordResponse,
  StoreListResponse,
  StoreStatus,
  StoreSummary,
  UserRole,
  UserStatus,
} from '../models/domain.models';
import { OfflineCacheService } from '../offline/offline-cache.service';
import { OfflineConnectivityService } from '../offline/offline-connectivity.service';

/**
 * Paginated platform users payload extracted from GET /api/admin/users body and headers.
 */
export interface AdminUsersPageResult {
  items: AdminUserSummary[];
  total: number;
  page: number;
  size: number;
  pages: number;
}

/**
 * API client for System Admin operations (/api/admin/**) and active BCRP rate caps (/api/rate-caps/active).
 */
@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly cache = inject(OfflineCacheService);
  private readonly connectivity = inject(OfflineConnectivityService);
  private readonly baseUrl = environment.apiUrl;

  private readonly _lastUsersPagination = signal<{
    total: number;
    pages: number;
    page: number;
    size: number;
  }>({ total: 0, pages: 1, page: 0, size: 30 });

  /** Pagination metadata extracted from the most recent GET /api/admin/users response headers. */
  public readonly lastUsersPagination = this._lastUsersPagination.asReadonly();

  /**
   * Lists affiliate stores filtered by status and search text along with active/inactive counts.
   *
   * @param status Optional store status ('ACTIVA' or 'INACTIVA').
   * @param q Optional search term matching RUC or business name.
   * @returns Observable of StoreListResponse.
   */
  public listStores(status?: StoreStatus, q?: string): Observable<StoreListResponse> {
    let params = new HttpParams();
    if (status) {
      params = params.set('status', status);
    }
    if (q && q.trim().length > 0) {
      params = params.set('q', q.trim());
    }
    return this.http.get<StoreListResponse>(`${this.baseUrl}/admin/stores`, { params });
  }

  /**
   * Registers a new store tenant and its primary store administrator account.
   *
   * @param payload Store registration data.
   * @returns Observable containing created store, admin user, and temporary password.
   */
  public createStore(payload: CreateStoreRequest): Observable<CreateStoreResponse> {
    return this.http.post<CreateStoreResponse>(`${this.baseUrl}/admin/stores`, payload);
  }

  /**
   * Updates a store's operational status ('ACTIVA' or 'INACTIVA') via PATCH /api/admin/stores/:id/status.
   *
   * @param storeId Target store UUID.
   * @param status Target StoreStatus.
   * @returns Observable of updated StoreSummary.
   */
  public updateStoreStatus(storeId: string, status: StoreStatus): Observable<StoreSummary> {
    return this.http.patch<StoreSummary>(`${this.baseUrl}/admin/stores/${storeId}/status`, {
      status,
    });
  }

  /**
   * Lists platform users filtered by role, status, search text, or page/size.
   * Parses X-Total-Count / X-Total-Pages headers into lastUsersPagination without breaking array callers.
   *
   * @param filters Optional role, status, search query, and pagination parameters.
   * @returns Observable of AdminUserSummary items.
   */
  public listUsers(filters?: {
    role?: UserRole;
    status?: UserStatus;
    q?: string;
    page?: number;
    size?: number;
  }): Observable<AdminUserSummary[]> {
    return this.listUsersPage(filters).pipe(map((result) => result.items));
  }

  /**
   * Lists platform users with explicit pagination metadata parsed from X-Total-Count / X-Total-Pages headers.
   *
   * @param filters Optional role, status, search query, and pagination parameters.
   * @returns Observable of AdminUsersPageResult.
   */
  public listUsersPage(filters?: {
    role?: UserRole;
    status?: UserStatus;
    q?: string;
    page?: number;
    size?: number;
  }): Observable<AdminUsersPageResult> {
    let params = new HttpParams();
    if (filters?.role) {
      params = params.set('role', filters.role);
    }
    if (filters?.status) {
      params = params.set('status', filters.status);
    }
    if (filters?.q && filters.q.trim().length > 0) {
      params = params.set('q', filters.q.trim());
    }
    if (filters?.page !== undefined) {
      params = params.set('page', String(filters.page));
    }
    if (filters?.size !== undefined) {
      params = params.set('size', String(filters.size));
    }
    return this.http
      .get<AdminUserSummary[]>(`${this.baseUrl}/admin/users`, { params, observe: 'response' })
      .pipe(map((resp) => this.extractUsersPage(resp, filters?.page ?? 0, filters?.size ?? 30)));
  }

  private extractUsersPage(
    resp: HttpResponse<AdminUserSummary[]>,
    requestedPage: number,
    requestedSize: number,
  ): AdminUsersPageResult {
    const items = resp.body ?? [];
    const totalHeader = Number(resp.headers?.get('X-Total-Count'));
    const pagesHeader = Number(resp.headers?.get('X-Total-Pages'));
    const pageHeader = Number(resp.headers?.get('X-Page'));
    const sizeHeader = Number(resp.headers?.get('X-Page-Size'));

    const total = Number.isFinite(totalHeader) && resp.headers?.has('X-Total-Count')
      ? totalHeader
      : items.length;
    const size = Number.isFinite(sizeHeader) && sizeHeader > 0 ? sizeHeader : requestedSize;
    const pages = Number.isFinite(pagesHeader) && pagesHeader >= 1
      ? pagesHeader
      : Math.max(1, Math.ceil(total / Math.max(1, size)));
    const page = Number.isFinite(pageHeader) && resp.headers?.has('X-Page')
      ? pageHeader
      : requestedPage;

    this._lastUsersPagination.set({ total, pages, page, size });
    return { items, total, page, size, pages };
  }

  /**
   * Updates the operational status of a platform user.
   *
   * @param userId User UUID.
   * @param status Target status ('ACTIVO', 'BLOQUEADO', or 'INACTIVO').
   * @returns Observable of updated AdminUserSummary.
   */
  public updateUserStatus(userId: string, status: UserStatus): Observable<AdminUserSummary> {
    return this.http.patch<AdminUserSummary>(`${this.baseUrl}/admin/users/${userId}/status`, {
      status,
    });
  }

  /**
   * Generates a new temporary password for a platform user.
   *
   * @param userId User UUID.
   * @returns Observable containing the new temporary password.
   */
  public resetUserPassword(userId: string): Observable<ResetPasswordResponse> {
    return this.http.post<ResetPasswordResponse>(
      `${this.baseUrl}/admin/users/${userId}/reset-password`,
      {},
    );
  }

  /**
   * Retrieves all configured historical and active BCRP rate caps.
   *
   * @returns Observable of RateCap list.
   */
  public listRateCaps(): Observable<RateCap[]> {
    return this.cache.readThrough(
      this.cacheScope(),
      'rate-caps-all',
      this.http.get<RateCap[]>(`${this.baseUrl}/admin/rate-caps`),
      this.connectivity,
    );
  }

  /**
   * Retrieves currently active BCRP compensatory and moratory rate ceilings for a currency.
   *
   * @param currency Target currency ('PEN' or 'USD').
   * @returns Observable of ActiveRateCapSummary.
   */
  public getActiveRateCaps(currency: CurrencyCode): Observable<ActiveRateCapSummary> {
    const params = new HttpParams().set('currency', currency);
    return this.cache.readThrough(
      this.cacheScope(),
      `rate-caps-active:${currency}`,
      this.http.get<ActiveRateCapSummary>(`${this.baseUrl}/rate-caps/active`, { params }),
      this.connectivity,
    );
  }

  /**
   * Publishes a new BCRP rate cap version.
   *
   * @param payload Rate cap parameters and effective validity range.
   * @returns Observable of created RateCap.
   */
  public createRateCap(payload: CreateRateCapRequest): Observable<RateCap> {
    return this.http.post<RateCap>(`${this.baseUrl}/admin/rate-caps`, payload);
  }

  /**
   * Queries platform audit logs filtered by action, entity, or limit.
   *
   * @param filters Optional query filters.
   * @returns Observable of AuditLogEntry items ordered newest first.
   */
  public listAuditLogs(filters?: {
    action?: string;
    entity?: string;
    from?: string;
    limit?: number;
  }): Observable<AuditLogEntry[]> {
    let params = new HttpParams();
    if (filters?.action) {
      params = params.set('action', filters.action.trim());
    }
    if (filters?.entity) {
      params = params.set('entity', filters.entity.trim());
    }
    if (filters?.from) {
      params = params.set('from', filters.from);
    }
    params = params.set('limit', String(filters?.limit ?? 100));
    return this.http.get<AuditLogEntry[]>(`${this.baseUrl}/admin/audit`, { params });
  }

  private cacheScope(): string {
    return this.auth.user()?.storeId ?? this.auth.user()?.id ?? 'global';
  }
}
