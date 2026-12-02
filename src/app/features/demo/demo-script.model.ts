/**
 * Browser window the presenter should use for a demo step.
 *
 * - `preparacion`: setup done before projecting (not shown to the audience).
 * - `tienda`: normal window signed in as the store administrator.
 * - `cliente`: incognito window signed in as the client.
 * - `admin`: platform administrator session.
 */
export type DemoWindow = 'preparacion' | 'tienda' | 'cliente' | 'admin';

/**
 * Demo account used in a step.
 */
export interface DemoLogin {
  /** Profile label shown on the login screen. */
  readonly profile: string;
  /** User identifier typed in the login form. */
  readonly user: string;
  /** Demo password (public demo credentials). */
  readonly password: string;
}

/**
 * One step of the presenter script.
 */
export interface DemoStep {
  /** Unique kebab-case identifier. */
  readonly id: string;
  /** Short area label, e.g. "Tienda · Cobranza". */
  readonly section: string;
  /** Step title shown in large type. */
  readonly title: string;
  /** Window where the step happens. */
  readonly window: DemoWindow;
  /** App path to open, e.g. "/store/collections". */
  readonly route?: string;
  /** Account to sign in with, when the step starts with a login. */
  readonly login?: DemoLogin;
  /** Concrete actions to perform, in order (HACER). */
  readonly actions: readonly string[];
  /** Figures or screen elements to point at (MOSTRAR). */
  readonly show: readonly string[];
  /** One natural sentence to say; a hint, not a teleprompter (DECIR). */
  readonly say: string;
  /** Short answers for likely questions (SI PREGUNTAN). */
  readonly ifAsked?: readonly string[];
  /** Professor checks covered, e.g. "Prueba 6" or "Verificación d". */
  readonly covers?: readonly string[];
  /** Step can be skipped when short on time. */
  readonly optional?: boolean;
  /** Step changes data (a good moment to know "Repetir este paso"). */
  readonly mutates?: boolean;
  /** Suggested duration in minutes. */
  readonly minutes: number;
}
