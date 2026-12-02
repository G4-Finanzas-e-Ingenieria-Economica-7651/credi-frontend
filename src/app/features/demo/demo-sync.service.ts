import { inject, Injectable, InjectionToken } from '@angular/core';

/** BroadcastChannel name shared by the presenter console and the app tabs. */
export const DEMO_CHANNEL_NAME = 'credi-demo';

const OFFLINE_QUEUE_KEY = 'credi_offline_queue_v1';
const OFFLINE_CACHE_PREFIX = 'credi_offline_cache_v1:';
const POS_DRAFT_KEY = 'credi_pos_draft_v1';

/** Creates the BroadcastChannel, or returns null when the browser lacks support. */
export const DEMO_CHANNEL_FACTORY = new InjectionToken<() => BroadcastChannel | null>(
  'DEMO_CHANNEL_FACTORY',
  {
    providedIn: 'root',
    factory: () => () =>
      typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(DEMO_CHANNEL_NAME),
  },
);

/** Reloads the current page; replaceable in tests. */
export const DEMO_RELOAD = new InjectionToken<() => void>('DEMO_RELOAD', {
  providedIn: 'root',
  factory: () => () => location.reload(),
});

/** Returns the current location pathname; replaceable in tests. */
export const DEMO_PATHNAME = new InjectionToken<() => string>('DEMO_PATHNAME', {
  providedIn: 'root',
  factory: () => () => location.pathname,
});

/**
 * Keeps other open tabs of the app consistent after the presenter restores the database:
 * they drop locally cached/queued data and reload.
 */
@Injectable({ providedIn: 'root' })
export class DemoSyncService {
  private readonly createChannel = inject(DEMO_CHANNEL_FACTORY);
  private readonly reload = inject(DEMO_RELOAD);
  private readonly pathname = inject(DEMO_PATHNAME);
  private channel: BroadcastChannel | null | undefined;
  private listening = false;

  /**
   * Announces to the other tabs that the database was restored.
   *
   * @param name Checkpoint name (or "reset") that was restored.
   */
  notifyRestored(name: string): void {
    this.getChannel()?.postMessage({ type: 'restored', name });
  }

  /**
   * Starts listening for restore announcements (call once at app start). The presenter console
   * itself ignores them. No-op when BroadcastChannel is unavailable.
   */
  listen(): void {
    if (this.listening) {
      return;
    }
    const channel = this.getChannel();
    if (!channel) {
      return;
    }
    this.listening = true;
    channel.onmessage = (event: MessageEvent) => this.onMessage(event.data);
  }

  private onMessage(data: unknown): void {
    if (
      typeof data !== 'object' ||
      data === null ||
      (data as { type?: unknown }).type !== 'restored'
    ) {
      return;
    }
    if (this.pathname().startsWith('/demo')) {
      return;
    }
    this.clearLocalState();
    this.reload();
  }

  private clearLocalState(): void {
    try {
      localStorage.removeItem(OFFLINE_QUEUE_KEY);
      const cacheKeys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(OFFLINE_CACHE_PREFIX)) {
          cacheKeys.push(key);
        }
      }
      cacheKeys.forEach((key) => localStorage.removeItem(key));
      sessionStorage.removeItem(POS_DRAFT_KEY);
    } catch {
      // Storage unavailable: still reload to refetch fresh data.
    }
  }

  private getChannel(): BroadcastChannel | null {
    if (this.channel === undefined) {
      this.channel = this.createChannel();
    }
    return this.channel;
  }
}
