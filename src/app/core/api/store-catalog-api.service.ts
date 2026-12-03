import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, catchError, of, tap, map, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { searchOfflineStockImages } from '../data/stock-products-catalog';
import {
  ProductItem,
  ProductStatus,
  SaveProductRequest,
  StockImageSuggestion,
} from '../models/domain.models';
import { OfflineCacheService } from '../offline/offline-cache.service';
import { OfflineConnectivityService } from '../offline/offline-connectivity.service';

/**
 * API client for managing the store's product and service catalog (/api/store/products).
 */
@Injectable({ providedIn: 'root' })
export class StoreCatalogApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly cache = inject(OfflineCacheService);
  private readonly connectivity = inject(OfflineConnectivityService);
  private readonly baseUrl = `${environment.apiUrl}/store/products`;

  /**
   * Lists products belonging to the authenticated store tenant with offline read-through cache.
   *
   * @param filters Optional search query (q), category filter, and inactive inclusion flag.
   * @returns Observable of ProductItem array.
   */
  public listProducts(filters?: {
    q?: string;
    category?: string;
    includeInactive?: boolean;
    status?: ProductStatus;
  }): Observable<ProductItem[]> {
    const scope = this.cacheScope();
    const q = filters?.q?.trim() ?? '';
    const category = filters?.category && filters.category !== 'Todos' ? filters.category : '';
    const includeInactive = filters?.includeInactive ?? false;
    const status = filters?.status;
    const cacheKey = status
      ? `catalog:${q}:${category}:${includeInactive}:${status}`
      : `catalog:${q}:${category}:${includeInactive}`;

    const readLocalFilteredFallback = (): ProductItem[] | null => {
      const exact = this.cache.get<ProductItem[]>(scope, cacheKey);
      if (exact) {
        return exact;
      }
      const master =
        this.cache.get<ProductItem[]>(scope, 'catalog:::true') ??
        this.cache.get<ProductItem[]>(scope, 'catalog:::false');
      if (!master) {
        return null;
      }
      const normalizedQ = this.normalizeSearch(q);
      return master.filter((item) => {
        if (!includeInactive && item.status === 'BAJA') {
          return false;
        }
        if (status && item.status !== status) {
          return false;
        }
        if (category && item.category !== category) {
          return false;
        }
        if (normalizedQ) {
          const hay = this.normalizeSearch(
            `${item.code} ${item.description} ${item.brand ?? ''} ${item.provider ?? ''}`,
          );
          if (!hay.includes(normalizedQ)) {
            return false;
          }
        }
        return true;
      });
    };

    if (!this.connectivity.refreshFromNavigator()) {
      const cached = readLocalFilteredFallback();
      if (cached !== null) {
        return of(cached);
      }
    }

    let params = new HttpParams();
    if (q.length > 0) {
      params = params.set('q', q);
    }
    if (category.length > 0) {
      params = params.set('category', category);
    }
    if (filters?.includeInactive !== undefined) {
      params = params.set('includeInactive', String(filters.includeInactive));
    }
    if (status) {
      params = params.set('status', status);
    }

    return this.http.get<ProductItem[]>(this.baseUrl, { params }).pipe(
      tap((items) => {
        this.connectivity.reportNetworkState(true);
        this.cache.set(scope, cacheKey, items);
      }),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 0) {
          this.connectivity.reportNetworkState(false);
          const fallback = readLocalFilteredFallback();
          if (fallback !== null) {
            return of(fallback);
          }
        }
        return throwError(() => err);
      }),
    );
  }

  /**
   * Searches curated stock product photos by Spanish product name, falling back to local catalog offline.
   *
   * @param query Search query (e.g. 'azucar rubia' or product description).
   * @param limit Maximum suggestions to return.
   * @returns Observable of matching StockImageSuggestion entries.
   */
  public searchStockImages(query: string, limit = 8): Observable<StockImageSuggestion[]> {
    const trimmed = (query ?? '').trim();
    const offlineFallback = (): StockImageSuggestion[] =>
      searchOfflineStockImages(trimmed, limit).map((item) => ({
        id: item.id,
        label: item.label,
        category: item.category,
        imageUrl: item.imageUrl,
        source: item.sourceUrl,
      }));

    if (!this.connectivity.refreshFromNavigator()) {
      return of(offlineFallback());
    }

    const params = new HttpParams().set('q', trimmed).set('limit', String(limit));
    return this.http.get<StockImageSuggestion[]>(`${this.baseUrl}/stock-images`, { params }).pipe(
      tap(() => this.connectivity.reportNetworkState(true)),
      map((items) => (items && items.length > 0 ? items.slice(0, limit) : offlineFallback())),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 0) {
          this.connectivity.reportNetworkState(false);
        }
        return of(offlineFallback());
      }),
    );
  }

  /**
   * Creates a new catalog product or service.
   *
   * @param payload Product data satisfying creditPrice >= cashPrice > 0.
   * @returns Observable of created ProductItem.
   */
  public createProduct(payload: SaveProductRequest): Observable<ProductItem> {
    return this.http.post<ProductItem>(this.baseUrl, payload);
  }

  /**
   * Updates an existing catalog product or service.
   *
   * @param productId Product UUID.
   * @param payload Updated product fields.
   * @returns Observable of updated ProductItem.
   */
  public updateProduct(productId: string, payload: SaveProductRequest): Observable<ProductItem> {
    return this.http.put<ProductItem>(`${this.baseUrl}/${productId}`, payload);
  }

  /**
   * Updates a product's logical availability status between ACTIVO, AGOTADO, and BAJA.
   *
   * @param productId Product UUID.
   * @param status Target status ('ACTIVO', 'AGOTADO', or 'BAJA').
   * @returns Observable of updated ProductItem.
   */
  public updateProductStatus(productId: string, status: ProductStatus): Observable<ProductItem> {
    return this.http.patch<ProductItem>(`${this.baseUrl}/${productId}/status`, { status });
  }

  /**
   * Uploads a JPG or PNG product thumbnail (<= 2 MB) to /api/store/products/:id/image.
   *
   * @param productId Product UUID.
   * @param file Validated image file selected by the user.
   * @returns Observable of updated ProductItem with stored imageUrl.
   */
  public uploadProductImage(productId: string, file: File): Observable<ProductItem> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<ProductItem>(`${this.baseUrl}/${productId}/image`, formData);
  }

  private cacheScope(): string {
    return this.auth.user()?.storeId ?? this.auth.user()?.id ?? 'anon';
  }

  private normalizeSearch(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }
}
