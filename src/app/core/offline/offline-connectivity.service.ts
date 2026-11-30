import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

/**
 * Reactive browser connectivity monitor for offline-first workflows.
 */
@Injectable({ providedIn: 'root' })
export class OfflineConnectivityService {
  private readonly destroyRef = inject(DestroyRef);

  private readonly _isOnline = signal<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  /** Current connectivity state updated live from browser online/offline events. */
  public readonly isOnline = this._isOnline.asReadonly();

  /** Convenience inverse signal indicating offline state. */
  public readonly isOffline = computed(() => !this._isOnline());

  constructor() {
    if (typeof window === 'undefined') {
      return;
    }

    const handleOnline = () => this._isOnline.set(true);
    const handleOffline = () => this._isOnline.set(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    });
  }

  /**
   * Synchronizes the internal connectivity signal with navigator.onLine.
   *
   * @returns Latest navigator connectivity flag.
   */
  public refreshFromNavigator(): boolean {
    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    this._isOnline.set(online);
    return online;
  }

  /**
   * Updates connectivity state explicitly when an HTTP request confirms network outage or recovery.
   *
   * @param online True when network connectivity succeeded, false when status === 0 outage occurred.
   */
  public reportNetworkState(online: boolean): void {
    this._isOnline.set(online);
  }
}
