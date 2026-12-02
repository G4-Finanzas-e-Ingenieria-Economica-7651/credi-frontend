import { computed, inject, Injectable, NgZone, signal } from '@angular/core';
import {
  asTypedMessage,
  DemoOp,
  DemoPresenceMessage,
  DemoRunResultMessage,
  DemoTabRole,
  DemoTabState,
} from '../../core/demo/demo-protocol';
import { DEMO_CHANNEL_FACTORY } from './demo-sync.service';

/** Interval between presence pings to the app tabs. */
export const DEMO_PING_INTERVAL_MS = 2500;
/** A tab not heard from for this long is considered closed. */
export const DEMO_PRESENCE_TTL_MS = 8000;
/** Without any visible app tab, a running action is reported as unanswered after this long. */
export const DEMO_NO_APP_AFTER_MS = 2500;
/** A running action that never reports back is reported as an error after this long. */
export const DEMO_RUN_TIMEOUT_MS = 40_000;

/** Autofill state of the current action as shown by the console. */
export type AutofillStatus = 'idle' | 'running' | 'ok' | 'wrong-tab' | 'error' | 'no-app';

/** Snapshot of the autofill of the current action. */
export interface AutofillState {
  readonly status: AutofillStatus;
  readonly runId?: string;
  /** Tab the action belongs to. */
  readonly window?: DemoTabRole;
  /** Failure detail. */
  readonly detail?: string;
  /** Label of the field that could not be filled. */
  readonly field?: string;
  /** For 'wrong-tab': what the action needs. */
  readonly needs?: DemoTabState;
  /** For 'wrong-tab': what the visible tab is. */
  readonly actual?: DemoTabState;
}

/** An app tab as last announced. */
export interface RemoteTab {
  readonly tabId: string;
  readonly visible: boolean;
  readonly state: DemoTabState;
  readonly path: string;
  readonly seenAt: number;
  readonly activeAt: number;
}

/**
 * Console-side half of the presenter autofill: sends runs to the app tabs over the 'credi-demo'
 * BroadcastChannel, tracks which app tab is visible and reports each run's outcome.
 */
@Injectable({ providedIn: 'root' })
export class DemoRemoteService {
  private readonly createChannel = inject(DEMO_CHANNEL_FACTORY);
  private readonly zone = inject(NgZone);

  private channel: BroadcastChannel | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private noAppTimer: ReturnType<typeof setTimeout> | null = null;
  private runTimer: ReturnType<typeof setTimeout> | null = null;
  private sequence = 0;

  private readonly _state = signal<AutofillState>({ status: 'idle' });
  private readonly _tabs = signal<readonly RemoteTab[]>([]);

  /** Autofill state of the latest run. */
  readonly state = this._state.asReadonly();

  /** App tabs currently known. */
  readonly tabs = this._tabs.asReadonly();

  /** The app tab that is visible right now, if any. */
  readonly visibleTab = computed(() =>
    this._tabs().reduce<RemoteTab | null>((current, tab) =>
      tab.visible && (!current || tab.activeAt >= current.activeAt) ? tab : current, null),
  );

  /** Starts listening and pinging (call when the console opens). */
  start(): void {
    if (this.channel) {
      return;
    }
    this.channel = this.createChannel();
    if (!this.channel) {
      return;
    }
    this.channel.onmessage = (event: MessageEvent) => this.zone.run(() => this.onMessage(event.data));
    this.ping();
    this.pingTimer = setInterval(() => this.ping(), DEMO_PING_INTERVAL_MS);
  }

  /** Stops pinging and closes the channel (call when the console closes). */
  stop(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.clearRunTimers();
    this.channel?.close();
    this.channel = null;
  }

  /**
   * Asks the visible app tab to run an action's ops.
   *
   * @param key Automation key `<stepId>.<actionId>`.
   * @param window Tab role the action belongs to.
   * @param ops Ops to execute.
   */
  run(key: string, window: DemoTabRole, ops: readonly DemoOp[]): void {
    this.cancel();
    const runId = `run-${Date.now().toString(36)}-${++this.sequence}`;
    this._state.set({ status: 'running', runId, window });
    this.channel?.postMessage({ type: 'demo-run', runId, key, window, ops });
    this.noAppTimer = setTimeout(() => {
      if (this._state().runId === runId && this._state().status === 'running' && !this.visibleTab()) {
        this._state.update((s) => ({ ...s, status: 'no-app' }));
      }
    }, DEMO_NO_APP_AFTER_MS);
    this.runTimer = setTimeout(() => {
      const current = this._state();
      if (current.runId === runId && (current.status === 'running' || current.status === 'no-app')) {
        this._state.set({
          status: 'error',
          runId,
          window,
          detail: 'La app no respondió a tiempo.',
        });
      }
    }, DEMO_RUN_TIMEOUT_MS);
  }

  /** Forgets the current run in every app tab and clears the state. */
  cancel(): void {
    const { runId, status } = this._state();
    if (runId && (status === 'running' || status === 'wrong-tab' || status === 'no-app')) {
      this.channel?.postMessage({ type: 'demo-cancel', runId });
    }
    this.clearRunTimers();
    this._state.set({ status: 'idle' });
  }

  private ping(): void {
    this.prune();
    this.channel?.postMessage({ type: 'demo-ping' });
  }

  private prune(): void {
    const limit = Date.now() - DEMO_PRESENCE_TTL_MS;
    this._tabs.update((tabs) => (tabs.some((t) => t.seenAt < limit) ? tabs.filter((t) => t.seenAt >= limit) : tabs));
  }

  private onMessage(data: unknown): void {
    const message = asTypedMessage(data);
    if (!message) {
      return;
    }
    if (message.type === 'demo-presence') {
      this.onPresence(message as DemoPresenceMessage);
    } else if (message.type === 'demo-run-result') {
      this.onResult(message as DemoRunResultMessage);
    }
  }

  private onPresence(message: DemoPresenceMessage): void {
    const tab: RemoteTab = {
      tabId: message.tabId,
      visible: message.visible,
      state: message.state,
      path: message.path,
      seenAt: Date.now(),
      activeAt: message.activeAt ?? 0,
    };
    this._tabs.update((tabs) => [...tabs.filter((t) => t.tabId !== tab.tabId), tab]);
  }

  private onResult(message: DemoRunResultMessage): void {
    const current = this._state();
    if (current.runId !== message.runId || current.status === 'idle') {
      return;
    }
    if (message.status === 'ok' || message.status === 'error') {
      this.clearRunTimers();
    }
    this._state.set({
      status: message.status,
      runId: message.runId,
      window: current.window,
      detail: message.detail,
      field: message.field,
      needs: message.needs,
      actual: message.actual,
    });
  }

  private clearRunTimers(): void {
    if (this.noAppTimer) {
      clearTimeout(this.noAppTimer);
      this.noAppTimer = null;
    }
    if (this.runTimer) {
      clearTimeout(this.runTimer);
      this.runTimer = null;
    }
  }
}
