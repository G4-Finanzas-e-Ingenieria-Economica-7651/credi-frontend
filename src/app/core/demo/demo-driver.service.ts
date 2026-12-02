import { DOCUMENT } from '@angular/common';
import { inject, Injectable, NgZone, OnDestroy } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { DEMO_KEY_STORAGE_KEY } from '../../features/demo/demo-api.service';
import {
  DEMO_CHANNEL_FACTORY,
  DEMO_PATHNAME,
} from '../../features/demo/demo-sync.service';
import { AuthService } from '../auth/auth.service';
import { UserRole } from '../models/domain.models';
import { DEMO_TIMING, DemoOpError, DemoOpRunner, DemoRunCancelledError } from './demo-op-runner';
import {
  asTypedMessage,
  DemoPresenceMessage,
  DemoRunMessage,
  DemoRunResultMessage,
  DemoTabState,
  opsRequireGuest,
} from './demo-protocol';

/** A run is forgotten when no matching tab became visible within this time. */
export const DEMO_PENDING_TTL_MS = 5 * 60 * 1000;

const ROLE_TO_STATE: Record<UserRole, DemoTabState> = {
  ADMIN_NEGOCIO: 'tienda',
  CLIENTE: 'cliente',
  ADMIN_SISTEMA: 'admin',
};

interface PendingRun {
  readonly message: DemoRunMessage;
  readonly receivedAt: number;
}

interface ActiveRun {
  readonly runId: string;
  cancelled: boolean;
}

/**
 * App-side half of the presenter autofill: listens on the 'credi-demo' BroadcastChannel for runs
 * sent by the console (/demo) and executes them in the visible tab whose session matches.
 *
 * Inactive unless this browser stores the demo key (checked on every message, so enabling the key
 * later needs no reload) and never active on the console route itself.
 */
@Injectable({ providedIn: 'root' })
export class DemoDriverService implements OnDestroy {
  private readonly createChannel = inject(DEMO_CHANNEL_FACTORY);
  private readonly pathname = inject(DEMO_PATHNAME);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly zone = inject(NgZone);
  private readonly doc = inject(DOCUMENT);
  private readonly timing = inject(DEMO_TIMING);
  private readonly tabId = `tab-${Math.random().toString(36).slice(2, 10)}`;

  private channel: BroadcastChannel | null = null;
  private started = false;
  private pending: PendingRun | null = null;
  private active: ActiveRun | null = null;
  private navigationSub: Subscription | null = null;
  private readonly onVisibility = () =>
    this.zone.run(() => {
      this.announce();
      this.attemptPending();
    });

  /** Starts listening (call once at app bootstrap). No-op when BroadcastChannel is unavailable. */
  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.channel = this.createChannel();
    if (!this.channel) {
      return;
    }
    this.channel.onmessage = (event: MessageEvent) => this.zone.run(() => this.onMessage(event.data));
    this.doc.addEventListener('visibilitychange', this.onVisibility);
    // A sign-in or sign-out ends in a navigation: retry the pending run since the tab state may now match.
    this.navigationSub = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        this.announce();
        this.attemptPending();
      });
    this.announce();
  }

  /** Stops listening and cancels any pending or running run. */
  ngOnDestroy(): void {
    this.doc.removeEventListener('visibilitychange', this.onVisibility);
    this.navigationSub?.unsubscribe();
    this.navigationSub = null;
    this.pending = null;
    if (this.active) {
      this.active.cancelled = true;
    }
    if (this.channel) {
      this.channel.onmessage = null;
      this.channel.close();
      this.channel = null;
    }
  }

  /** Whether this browser holds the demo key (the autofill is inactive otherwise). */
  isEnabled(): boolean {
    try {
      const value = localStorage.getItem(DEMO_KEY_STORAGE_KEY);
      return value !== null && value.trim().length > 0;
    } catch {
      return false;
    }
  }

  /** What this tab currently is: a session role or signed out. */
  currentState(): DemoTabState {
    const role = this.auth.role();
    return role ? ROLE_TO_STATE[role] : 'guest';
  }

  private isConsole(): boolean {
    return this.pathname().startsWith('/demo');
  }

  private isVisible(): boolean {
    return this.doc.visibilityState === 'visible';
  }

  private onMessage(data: unknown): void {
    const message = asTypedMessage(data);
    if (!message || !this.isEnabled() || this.isConsole()) {
      return;
    }
    switch (message.type) {
      case 'demo-ping':
        this.announce();
        break;
      case 'demo-run':
        this.onRun(message as DemoRunMessage);
        break;
      case 'demo-cancel':
        this.onCancel((message as { runId?: string }).runId);
        break;
      case 'demo-run-result':
        // Another tab executed the run: do not execute it later when this tab becomes visible.
        // A 'wrong-tab' answer only means the visible tab did not match, so the run stays pending.
        if (
          this.pending?.message.runId === (message as { runId?: string }).runId &&
          (message as { status?: string }).status !== 'wrong-tab'
        ) {
          this.pending = null;
        }
        break;
    }
  }

  private onRun(message: DemoRunMessage): void {
    if (typeof message.runId !== 'string' || !Array.isArray(message.ops)) {
      return;
    }
    if (this.active) {
      this.active.cancelled = true;
    }
    this.pending = { message, receivedAt: Date.now() };
    this.attemptPending();
  }

  private onCancel(runId: string | undefined): void {
    if (this.pending?.message.runId === runId) {
      this.pending = null;
    }
    if (this.active && this.active.runId === runId) {
      this.active.cancelled = true;
    }
  }

  /** Executes the pending run when this tab is visible and its session matches. */
  private attemptPending(): void {
    const pending = this.pending;
    if (!pending || !this.isEnabled() || this.isConsole() || !this.isVisible()) {
      return;
    }
    if (Date.now() - pending.receivedAt > DEMO_PENDING_TTL_MS) {
      this.pending = null;
      return;
    }
    const { message } = pending;
    const needs: DemoTabState = opsRequireGuest(message.ops) ? 'guest' : message.window;
    const actual = this.currentState();
    if (needs !== actual) {
      this.post({
        type: 'demo-run-result',
        runId: message.runId,
        status: 'wrong-tab',
        needs,
        actual,
      });
      return;
    }
    this.pending = null;
    void this.execute(message);
  }

  private async execute(message: DemoRunMessage): Promise<void> {
    const run: ActiveRun = { runId: message.runId, cancelled: false };
    this.active = run;
    const runner = new DemoOpRunner(this.router, this.doc, this.timing);
    try {
      await runner.run(message.ops, () => run.cancelled);
      this.post({ type: 'demo-run-result', runId: message.runId, status: 'ok' });
    } catch (err) {
      if (err instanceof DemoRunCancelledError || run.cancelled) {
        return;
      }
      this.post({
        type: 'demo-run-result',
        runId: message.runId,
        status: 'error',
        detail: err instanceof Error ? err.message : 'Error desconocido',
        field: err instanceof DemoOpError ? err.field : undefined,
      });
    } finally {
      if (this.active === run) {
        this.active = null;
      }
    }
  }

  private announce(): void {
    if (!this.isEnabled() || this.isConsole()) {
      return;
    }
    const presence: DemoPresenceMessage = {
      type: 'demo-presence',
      tabId: this.tabId,
      visible: this.isVisible(),
      state: this.currentState(),
      path: this.router.url,
    };
    this.post(presence);
  }

  private post(message: DemoRunResultMessage | DemoPresenceMessage): void {
    this.channel?.postMessage(message);
  }
}
