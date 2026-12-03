/**
 * Wire protocol between the presenter console (/demo) and the app tabs over the 'credi-demo'
 * BroadcastChannel. The existing `{ type: 'restored', name }` message is handled elsewhere
 * (DemoSyncService) and is not part of this protocol.
 */

/** App session roles a tab can be driven as. */
export type DemoTabRole = 'tienda' | 'cliente' | 'admin';

/** What a tab currently is: one of the session roles, or signed out. */
export type DemoTabState = DemoTabRole | 'guest';

/** Common options of the ops that act on an element. */
interface DemoElementOp {
  /** `data-testid` of the target element. */
  readonly testid: string;
  /** Label of the console field this op fills, so a failure can say what to type by hand. */
  readonly field?: string;
}

/** Navigates the SPA with the Router (skipped when already on that path). */
export interface DemoNavigateOp {
  readonly op: 'navigate';
  /** App URL, e.g. "/store/pos" or "/store/collections?clientId=...". */
  readonly url: string;
  readonly field?: string;
}

/** Waits until an element exists. */
export interface DemoWaitForOp {
  readonly op: 'waitFor';
  readonly testid: string;
  /** Maximum wait in milliseconds (default 8000). */
  readonly timeoutMs?: number;
  readonly field?: string;
}

/** Pauses, e.g. to let a list reload after a filter change. */
export interface DemoWaitOp {
  readonly op: 'wait';
  readonly ms: number;
}

/** Types a value into a text-like input with a natural typing effect. */
export interface DemoFillOp extends DemoElementOp {
  readonly op: 'fill';
  readonly value: string;
  /** Sets the whole value at once when partial values have side effects. */
  readonly instant?: boolean;
  /** Blurs the field afterwards so validation messages appear. */
  readonly blur?: boolean;
  /** Verifies the live value after the action settles and retries the fill once if needed. */
  readonly verify?: boolean;
}

/** Selects an option of a native select, by value or by (accent-insensitive) option text. */
export interface DemoSelectOp extends DemoElementOp {
  readonly op: 'select';
  /** Exact value or label, value prefix, or a set of words from the option label. */
  readonly value: string;
  /** For an ISO date, match option values by calendar day and verify after rendering. */
  readonly matchByDate?: boolean;
  /** When true, a missing option is not an error (the op is skipped). */
  readonly optional?: boolean;
}

/** Sets a checkbox. */
export interface DemoCheckOp extends DemoElementOp {
  readonly op: 'check';
  readonly checked: boolean;
}

/** Clicks an opener, tab, menu or list item. Never used for buttons that commit data. */
export interface DemoClickOp extends DemoElementOp {
  readonly op: 'click';
  /** Skip the click when an element with this `data-testid` already exists. */
  readonly skipIfPresent?: string;
}

/** Scrolls an element into view. */
export interface DemoScrollToOp extends DemoElementOp {
  readonly op: 'scrollTo';
}

/** One automatable step. */
export type DemoOp =
  | DemoNavigateOp
  | DemoWaitForOp
  | DemoWaitOp
  | DemoFillOp
  | DemoSelectOp
  | DemoCheckOp
  | DemoClickOp
  | DemoScrollToOp;

/** Console to app: run an action's ops in the visible tab that matches `window`. */
export interface DemoRunMessage {
  readonly type: 'demo-run';
  /** Unique id of this run; results and cancellations refer to it. */
  readonly runId: string;
  /** Automation key `<stepId>.<actionId>`. */
  readonly key: string;
  /** Tab role the action belongs to. */
  readonly window: DemoTabRole;
  readonly ops: readonly DemoOp[];
}

/** Console to app: forget a pending or running run. */
export interface DemoCancelMessage {
  readonly type: 'demo-cancel';
  readonly runId: string;
}

/** Console to app: every app tab answers with a presence message. */
export interface DemoPingMessage {
  readonly type: 'demo-ping';
}

/** App to other tabs: a tab claimed this run and is about to execute it. */
export interface DemoRunClaimMessage {
  readonly type: 'demo-run-claim';
  readonly runId: string;
}

/** Outcome of a run. */
export type DemoRunStatus = 'ok' | 'wrong-tab' | 'error';

/** App to console: result of a run (also used to ask for a different tab). */
export interface DemoRunResultMessage {
  readonly type: 'demo-run-result';
  readonly runId: string;
  readonly status: DemoRunStatus;
  /** Human readable detail (error cause). */
  readonly detail?: string;
  /** Label of the field that could not be filled. */
  readonly field?: string;
  /** For 'wrong-tab': the tab state the action needs. */
  readonly needs?: DemoTabState;
  /** For 'wrong-tab': what the answering (visible) tab currently is. */
  readonly actual?: DemoTabState;
}

/** App to console: who I am and whether I am the visible tab. */
export interface DemoPresenceMessage {
  readonly type: 'demo-presence';
  readonly tabId: string;
  readonly visible: boolean;
  /** Last time the presenter activated this tab. Polling for presence leaves this untouched. */
  readonly activeAt?: number;
  readonly state: DemoTabState;
  readonly path: string;
}

/** Messages the console sends. */
export type DemoConsoleMessage = DemoRunMessage | DemoCancelMessage | DemoPingMessage;

/** Messages an app tab sends. */
export type DemoAppMessage = DemoRunClaimMessage | DemoRunResultMessage | DemoPresenceMessage;

/**
 * Narrows an unknown BroadcastChannel payload to an object with a string `type`.
 *
 * @param data Payload received.
 * @returns The payload typed loosely, or null when it is not a typed message.
 */
export function asTypedMessage(data: unknown): { type: string } | null {
  if (typeof data !== 'object' || data === null) {
    return null;
  }
  return typeof (data as { type?: unknown }).type === 'string' ? (data as { type: string }) : null;
}

/** Routes and controls for screens guarded by guestOnlyGuard. */
const GUEST_URL_PREFIXES = ['/login', '/afiliar-tienda'];
const GUEST_TESTID_PREFIXES = ['login-', 'affiliation-'];

/**
 * Tells whether the ops open or interact with a signed-out screen.
 *
 * @param ops Ops of the run.
 * @returns True when the run must happen on a tab without a session.
 */
export function opsRequireGuest(ops: readonly DemoOp[]): boolean {
  return ops.some(
    (op) =>
      (op.op === 'navigate' && GUEST_URL_PREFIXES.some((prefix) => op.url.startsWith(prefix))) ||
      ('testid' in op && GUEST_TESTID_PREFIXES.some((prefix) => op.testid.startsWith(prefix))),
  );
}
