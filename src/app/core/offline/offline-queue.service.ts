import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, from, map, of, reduce, concatMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CreatePurchaseRequest, CurrencyCode, PurchaseRecord } from '../models/domain.models';
import { extractErrorMessage } from '../utils/format.util';
import { OfflineConnectivityService } from './offline-connectivity.service';

const QUEUE_STORAGE_KEY = 'credi_offline_queue_v1';

/**
 * Queued offline POS purchase awaiting backend synchronization.
 */
export interface OfflineQueuedPurchase {
  id: string;
  type: 'POS_PURCHASE';
  userId: string;
  storeId: string;
  clientId: string;
  clientName: string;
  totalAmount: number;
  currency: CurrencyCode;
  payload: CreatePurchaseRequest;
  createdAt: string;
  attempts: number;
  lastError: string | null;
}

/**
 * Summary returned after processing the offline synchronization queue.
 */
export interface OfflineSyncSummary {
  synced: number;
  failed: number;
  remaining: number;
}

/**
 * Confirmation record emitted when a queued offline POS purchase is accepted by POST /store/purchases.
 */
export interface SyncedOfflinePurchaseNotice {
  queuedId: string;
  ticketCode: string;
  clientName: string;
  totalCredit: number;
  syncedAt: string;
}

/**
 * Persistent offline mutation queue for POS purchases registered while disconnected.
 */
@Injectable({ providedIn: 'root' })
export class OfflineQueueService {
  private readonly http = inject(HttpClient);
  private readonly connectivity = inject(OfflineConnectivityService);

  private readonly _items = signal<OfflineQueuedPurchase[]>(this.loadFromStorage());
  private readonly _isSyncing = signal<boolean>(false);
  private readonly _lastSyncMessage = signal<string | null>(null);
  private readonly _recentlySyncedPurchases = signal<SyncedOfflinePurchaseNotice[]>([]);

  /** All queued operations persisted on this device. */
  public readonly items = this._items.asReadonly();

  /** Total count of queued items across the device. */
  public readonly totalCount = computed(() => this._items().length);

  /** Whether a background or manual synchronization pass is currently running. */
  public readonly isSyncing = this._isSyncing.asReadonly();

  /** Latest human-readable Spanish outcome message from synchronization. */
  public readonly lastSyncMessage = this._lastSyncMessage.asReadonly();

  /** Purchases recently confirmed by POST /store/purchases during background or manual sync. */
  public readonly recentlySyncedPurchases = this._recentlySyncedPurchases.asReadonly();

  /**
   * Lists queued purchases belonging to the specified user (or all if omitted).
   *
   * @param userId Current authenticated user ID.
   * @returns Matching queued items ordered oldest-first.
   */
  public itemsForUser(userId: string | null | undefined): OfflineQueuedPurchase[] {
    if (!userId) {
      return [];
    }
    return this._items().filter((item) => item.userId === userId);
  }

  /**
   * Counts pending offline items belonging to the specified user.
   *
   * @param userId Current authenticated user ID.
   * @returns Pending queue count.
   */
  public countForUser(userId: string | null | undefined): number {
    return this.itemsForUser(userId).length;
  }

  /**
   * Appends a POS purchase to the persistent offline synchronization queue.
   *
   * @param params Metadata and CreatePurchaseRequest payload to sync when online.
   * @returns Created queue record.
   */
  public enqueuePurchase(params: {
    userId: string;
    storeId: string;
    clientName: string;
    totalAmount: number;
    currency: CurrencyCode;
    payload: CreatePurchaseRequest;
  }): OfflineQueuedPurchase {
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const entry: OfflineQueuedPurchase = {
      id,
      type: 'POS_PURCHASE',
      userId: params.userId,
      storeId: params.storeId,
      clientId: params.payload.clientId,
      clientName: params.clientName,
      totalAmount: params.totalAmount,
      currency: params.currency,
      payload: params.payload,
      createdAt: new Date().toISOString(),
      attempts: 0,
      lastError: null,
    };

    const next = [...this._items(), entry];
    this.saveItems(next);
    this._lastSyncMessage.set(
      `Compra de ${params.clientName} guardada en cola local para sincronizar al recuperar red.`,
    );
    return entry;
  }

  /**
   * Removes an item from the offline queue by ID.
   *
   * @param id Queued entry identifier.
   */
  public remove(id: string): void {
    const next = this._items().filter((item) => item.id !== id);
    this.saveItems(next);
  }

  /**
   * Replays all pending queued purchases for the active user against POST /api/store/purchases.
   *
   * @param userId Optional user ID filter; syncs all matching items when present.
   * @returns Observable emitting synchronization counts after the pass completes.
   */
  public syncAll(userId?: string | null): Observable<OfflineSyncSummary> {
    if (this._isSyncing()) {
      const remaining = userId ? this.countForUser(userId) : this._items().length;
      return of({ synced: 0, failed: 0, remaining });
    }

    const targets = userId ? this.itemsForUser(userId) : this._items();
    if (targets.length === 0) {
      return of({ synced: 0, failed: 0, remaining: 0 });
    }

    if (!this.connectivity.refreshFromNavigator()) {
      this._lastSyncMessage.set('Aun sin conexion a internet. Las ventas siguen protegidas en este equipo.');
      return of({ synced: 0, failed: 0, remaining: targets.length });
    }

    this._isSyncing.set(true);
    this._lastSyncMessage.set(null);

    return from(targets).pipe(
      concatMap((item) => {
        const syncPayload: CreatePurchaseRequest = {
          ...item.payload,
          offlineSync: true,
        };
        return this.http.post<PurchaseRecord>(`${environment.apiUrl}/store/purchases`, syncPayload).pipe(
          map((record) => {
            this.connectivity.reportNetworkState(true);
            this.remove(item.id);
            this._recentlySyncedPurchases.update((curr) => [
              ...curr,
              {
                queuedId: item.id,
                ticketCode: record.ticketCode,
                clientName: item.clientName,
                totalCredit: record.totalCredit,
                syncedAt: new Date().toISOString(),
              },
            ]);
            return { synced: 1, failed: 0 };
          }),
          catchError((err: unknown) => {
            if (err instanceof HttpErrorResponse && err.status === 0) {
              this.connectivity.reportNetworkState(false);
              this.updateItemError(item.id, 'Sin conexion al servidor');
            } else {
              this.updateItemError(
                item.id,
                extractErrorMessage(err, 'No se pudo sincronizar esta venta.'),
              );
            }
            return of({ synced: 0, failed: 1 });
          }),
        );
      }),
      reduce(
        (acc, step) => ({
          synced: acc.synced + step.synced,
          failed: acc.failed + step.failed,
        }),
        { synced: 0, failed: 0 },
      ),
      map((result) => {
        const remaining = userId ? this.countForUser(userId) : this._items().length;
        if (result.synced > 0 && result.failed === 0) {
          this._lastSyncMessage.set(
            `Sincronizacion completada: ${result.synced} ${result.synced === 1 ? 'venta enviada' : 'ventas enviadas'}.`,
          );
        } else if (result.synced > 0 && result.failed > 0) {
          this._lastSyncMessage.set(
            `Se sincronizaron ${result.synced} ventas; ${result.failed} pendientes de revision.`,
          );
        } else if (result.failed > 0) {
          this._lastSyncMessage.set(
            'No se pudo sincronizar la cola en este momento. Revisa tu conexion o los datos del cliente.',
          );
        }
        return {
          synced: result.synced,
          failed: result.failed,
          remaining,
        };
      }),
      finalize(() => {
        this._isSyncing.set(false);
      }),
    );
  }

  /**
   * Clears the user-visible synchronization status alert.
   */
  public clearStatusMessage(): void {
    this._lastSyncMessage.set(null);
  }

  /**
   * Consumes and removes a live sync confirmation record for a specific queued purchase ID.
   *
   * @param queuedId Queued purchase UUID.
   * @returns Matching SyncedOfflinePurchaseNotice or null when absent.
   */
  public consumeSyncedNotice(queuedId: string): SyncedOfflinePurchaseNotice | null {
    const match =
      this._recentlySyncedPurchases().find((entry) => entry.queuedId === queuedId) ?? null;
    if (match) {
      this._recentlySyncedPurchases.update((curr) =>
        curr.filter((entry) => entry.queuedId !== queuedId),
      );
    }
    return match;
  }

  private updateItemError(id: string, message: string): void {
    const next = this._items().map((item) =>
      item.id === id
        ? {
            ...item,
            attempts: item.attempts + 1,
            lastError: message,
          }
        : item,
    );
    this.saveItems(next);
  }

  private saveItems(items: OfflineQueuedPurchase[]): void {
    this._items.set(items);
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota limits.
    }
  }

  private loadFromStorage(): OfflineQueuedPurchase[] {
    if (typeof localStorage === 'undefined') {
      return [];
    }
    try {
      const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as OfflineQueuedPurchase[]) : [];
    } catch {
      return [];
    }
  }
}
