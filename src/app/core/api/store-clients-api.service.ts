import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, catchError, of, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import {
  AccountStatement,
  ClientDetail,
  ClientStatus,
  ClientSummary,
  CreateClientRequest,
  CreateClientResponse,
  UpdateClientRequest,
} from '../models/domain.models';
import { OfflineCacheService } from '../offline/offline-cache.service';
import { OfflineConnectivityService } from '../offline/offline-connectivity.service';

/**
 * API client for managing store credit clients, conditions, and account statements.
 */
@Injectable({ providedIn: 'root' })
export class StoreClientsApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly cache = inject(OfflineCacheService);
  private readonly connectivity = inject(OfflineConnectivityService);
  private readonly baseUrl = `${environment.apiUrl}/store/clients`;

  /**
   * Lists credit clients registered in the authenticated store with offline read-through cache.
   *
   * @param filters Optional search text (q: DNI, code, or name) and status filter.
   * @returns Observable of ClientSummary array.
   */
  public listClients(filters?: {
    q?: string;
    status?: ClientStatus;
  }): Observable<ClientSummary[]> {
    const scope = this.cacheScope();
    const q = filters?.q?.trim() ?? '';
    const status = filters?.status ?? '';
    const cacheKey = `clients:${q}:${status}`;

    const readFallback = (): ClientSummary[] | null => {
      const exact = this.cache.get<ClientSummary[]>(scope, cacheKey);
      if (exact) {
        return exact;
      }
      const master = this.cache.get<ClientSummary[]>(scope, 'clients::');
      if (!master) {
        return null;
      }
      const normQ = q
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      return master.filter((c) => {
        if (status && c.status !== status) {
          return false;
        }
        if (normQ) {
          const hay = `${c.fullName} ${c.clientCode} ${c.documentNumber}`
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
          if (!hay.includes(normQ)) {
            return false;
          }
        }
        return true;
      });
    };

    if (!this.connectivity.refreshFromNavigator()) {
      const cached = readFallback();
      if (cached !== null) {
        return of(cached);
      }
    }

    let params = new HttpParams();
    if (q.length > 0) {
      params = params.set('q', q);
    }
    if (filters?.status) {
      params = params.set('status', filters.status);
    }

    return this.http.get<ClientSummary[]>(this.baseUrl, { params }).pipe(
      tap((items) => {
        this.connectivity.reportNetworkState(true);
        this.cache.set(scope, cacheKey, items);
      }),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 0) {
          this.connectivity.reportNetworkState(false);
          const fallback = readFallback();
          if (fallback !== null) {
            return of(fallback);
          }
        }
        return throwError(() => err);
      }),
    );
  }

  /**
   * Fetches complete credit details and active conditions for a single client.
   *
   * @param clientId Client UUID.
   * @returns Observable of ClientDetail.
   */
  public getClient(clientId: string): Observable<ClientDetail> {
    return this.cache.readThrough(
      this.cacheScope(),
      `client-detail:${clientId}`,
      this.http.get<ClientDetail>(`${this.baseUrl}/${clientId}`),
      this.connectivity,
    );
  }

  /**
   * Registers a new client, sets initial credit conditions, and issues a portal account.
   *
   * @param payload Client identification and validated credit condition payload.
   * @returns Observable with ClientDetail and generated temporary password.
   */
  public createClient(payload: CreateClientRequest): Observable<CreateClientResponse> {
    return this.http.post<CreateClientResponse>(this.baseUrl, payload);
  }

  /**
   * Updates client profile data and versions their active credit conditions.
   *
   * @param clientId Client UUID.
   * @param payload Updated profile and credit conditions.
   * @returns Observable of updated ClientDetail.
   */
  public updateClient(clientId: string, payload: UpdateClientRequest): Observable<ClientDetail> {
    return this.http.put<ClientDetail>(`${this.baseUrl}/${clientId}`, payload);
  }

  /**
   * Updates a client's operational standing (ACTIVO, BLOQUEADO, or INACTIVO).
   *
   * @param clientId Client UUID.
   * @param status Target ClientStatus.
   * @returns Observable of updated ClientDetail.
   */
  public updateClientStatus(clientId: string, status: ClientStatus): Observable<ClientDetail> {
    return this.http.patch<ClientDetail>(`${this.baseUrl}/${clientId}/status`, { status });
  }

  /**
   * Retrieves the full merchant-side account statement for Screen 8 with paginated purchases.
   *
   * @param clientId Client UUID.
   * @param page Zero-based purchases page index.
   * @param size Page size for purchases list.
   * @returns Observable of AccountStatement.
   */
  public getAccountStatement(
    clientId: string,
    page = 0,
    size = 20,
  ): Observable<AccountStatement> {
    const params = new HttpParams()
      .set('page', String(page))
      .set('size', String(size));
    const cacheKey =
      page === 0 && size === 20 ? `statement:${clientId}` : `statement:${clientId}:${page}:${size}`;
    return this.cache.readThrough(
      this.cacheScope(),
      cacheKey,
      this.http.get<AccountStatement>(`${this.baseUrl}/${clientId}/statement`, { params }),
      this.connectivity,
    );
  }

  private cacheScope(): string {
    return this.auth.user()?.storeId ?? this.auth.user()?.id ?? 'anon';
  }
}
