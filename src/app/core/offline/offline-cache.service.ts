import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, catchError, of, tap, throwError } from 'rxjs';
import { OfflineConnectivityService } from './offline-connectivity.service';

const CACHE_PREFIX = 'credi_offline_cache_v1:';

interface CacheEnvelope<T> {
  updatedAt: string;
  data: T;
}

/**
 * Scoped localStorage read-through cache for store and client domain snapshots.
 */
@Injectable({ providedIn: 'root' })
export class OfflineCacheService {
  /**
   * Executes an HTTP GET observable with offline-first scoped read-through caching.
   *
   * @param scope Tenant or user identifier isolating cached records.
   * @param key Resource key within the scope.
   * @param request$ Live HTTP observable to run when online.
   * @param connectivity Optional connectivity monitor updated from request outcome.
   * @returns Observable emitting fresh server data or cached snapshot when offline.
   */
  public readThrough<T>(
    scope: string,
    key: string,
    request$: Observable<T>,
    connectivity?: OfflineConnectivityService,
  ): Observable<T> {
    if (connectivity && !connectivity.refreshFromNavigator()) {
      const offlineSnapshot = this.get<T>(scope, key);
      if (offlineSnapshot !== null) {
        return of(offlineSnapshot);
      }
    }

    return request$.pipe(
      tap((data) => {
        connectivity?.reportNetworkState(true);
        this.set(scope, key, data);
      }),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 0) {
          connectivity?.reportNetworkState(false);
          const fallback = this.get<T>(scope, key);
          if (fallback !== null) {
            return of(fallback);
          }
        }
        return throwError(() => err);
      }),
    );
  }
  /**
   * Reads a cached snapshot scoped by tenant/user identifier.
   *
   * @param scope Tenant or user identifier isolating cached records.
   * @param key Resource key such as 'catalog-products' or 'clients-list'.
   * @returns Parsed cached data or null when absent/corrupt.
   */
  public get<T>(scope: string, key: string): T | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }

    const storageKey = this.buildKey(scope, key);
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as CacheEnvelope<T>;
      return parsed && 'data' in parsed ? parsed.data : null;
    } catch {
      return null;
    }
  }

  /**
   * Persists a JSON-serializable snapshot under a scoped cache key.
   *
   * @param scope Tenant or user identifier isolating cached records.
   * @param key Resource key such as 'catalog-products'.
   * @param value Snapshot payload to cache.
   */
  public set<T>(scope: string, key: string, value: T): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    const storageKey = this.buildKey(scope, key);
    const envelope: CacheEnvelope<T> = {
      updatedAt: new Date().toISOString(),
      data: value,
    };

    try {
      localStorage.setItem(storageKey, JSON.stringify(envelope));
    } catch {
      // Ignore storage quota saturation without interrupting live UI operation.
    }
  }

  /**
   * Removes a single cached key for a scope.
   *
   * @param scope Tenant or user identifier.
   * @param key Resource key to remove.
   */
  public remove(scope: string, key: string): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    localStorage.removeItem(this.buildKey(scope, key));
  }

  /**
   * Clears all cached snapshots belonging to a specific scope.
   *
   * @param scope Tenant or user identifier to purge.
   */
  public clearScope(scope: string): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    const prefix = `${CACHE_PREFIX}${this.sanitizeSegment(scope)}:`;
    const keysToDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        keysToDelete.push(k);
      }
    }
    for (const k of keysToDelete) {
      localStorage.removeItem(k);
    }
  }

  /**
   * Clears all Credi offline cached snapshots on sign-out or authorization invalidation.
   */
  public clearAll(): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    const keysToDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) {
        keysToDelete.push(k);
      }
    }
    for (const k of keysToDelete) {
      localStorage.removeItem(k);
    }
  }

  private buildKey(scope: string, key: string): string {
    return `${CACHE_PREFIX}${this.sanitizeSegment(scope)}:${this.sanitizeSegment(key)}`;
  }

  private sanitizeSegment(segment: string): string {
    return (segment || 'global').trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  }
}
