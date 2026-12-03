/**
 * App tab the presenter should use for a demo step.
 *
 * - `preparacion`: setup done before sharing the screen (not shown to the audience).
 * - `tienda`: tab signed in as the store administrator.
 * - `cliente`: tab signed in as the client (María).
 * - `admin`: tab signed in as the platform administrator.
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
 * Value the autofill loads into the app; also shown so the presenter can type or copy it by hand.
 */
export interface DemoField {
  /** Field label as it reads on screen, e.g. "DNI / CE". */
  readonly label: string;
  /** Value to load, e.g. "1234". */
  readonly value: string;
}

/**
 * One atomic beat of a step: pressing "Siguiente" advances to the next beat without auto-filling.
 */
export interface DemoAction {
  /** Unique kebab-case id within the step; the automation key is `<stepId>.<actionId>`. */
  readonly id: string;
  /** Tab for this action when it differs from the step's default. */
  readonly window?: DemoWindow;
  /** The action takes place on a signed-out screen even when it has no autofill. */
  readonly requiresGuest?: boolean;
  /** What happens on screen or what the presenter does (HACER). */
  readonly do: string;
  /** Data the presenter can copy or load with backup autofill for this action. */
  readonly fields?: readonly DemoField[];
  /** Exact label of the button the presenter presses. */
  readonly press?: string;
  /** What to say during this action (DECIR), formatted with `\n` bullets when useful. */
  readonly say?: string;
  /** Figures to point at during this action (MOSTRAR). An empty list hides the step summary here. */
  readonly show?: readonly string[];
  /** Optional annotated guide screenshot path for this action. */
  readonly guideImage?: string;
  /** Short cue describing what the red box/arrow points to in the guide screenshot. */
  readonly guideCaption?: string;
  /** Optional prepared Yape/Plin/POS voucher image path for this action. */
  readonly voucherImage?: string;
  /** Label describing the prepared voucher, e.g. "Voucher Yape · S/ 143.19 · OP-778219". */
  readonly voucherLabel?: string;
}

/**
 * Likely question and a ready answer (SI PREGUNTAN).
 */
export interface DemoQA {
  /** Question as the professor might ask it. */
  readonly q: string;
  /** Short, precise answer. */
  readonly a: string;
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
  /** Tab where the step happens. */
  readonly window: DemoWindow;
  /** App path the step starts on, e.g. "/store/collections". */
  readonly route?: string;
  /** Account to sign in with, when the step starts with a login. */
  readonly login?: DemoLogin;
  /** What to say when the step starts (DECIR), formatted with `\n` bullets for calm reading. */
  readonly say: string;
  /** Values and screen cues for calculator verification. */
  readonly profCheck?: readonly string[];
  /** Beats of the step, in order. */
  readonly actions: readonly DemoAction[];
  /** Key figures of the whole step (MOSTRAR). */
  readonly show: readonly string[];
  /** Likely questions with answers (SI PREGUNTAN). */
  readonly ifAsked?: readonly DemoQA[];
  /** Professor checks covered, e.g. "Prueba 6" or "Verificación d". */
  readonly covers?: readonly string[];
  /** Step can be skipped when short on time. */
  readonly optional?: boolean;
  /** Step changes data (a good moment to know "Repetir este paso"). */
  readonly mutates?: boolean;
  /** Suggested duration in minutes. */
  readonly minutes: number;
  /** Annotated guide screenshot path, e.g. "/assets/demo/steps/paso-01.png". */
  readonly guideImage?: string;
  /** Short cue describing what the red box/arrow points to. */
  readonly guideCaption?: string;
  /** Prepared Yape/Plin/POS voucher image path, e.g. "/assets/demo/vouchers/yape-maria-143-19.png". */
  readonly voucherImage?: string;
  /** Label describing the prepared voucher, e.g. "Voucher Yape · S/ 143.19 · OP-778219". */
  readonly voucherLabel?: string;
  /** True for optional Q&A / negative validation steps separated from the 20-min main track. */
  readonly extraOnly?: boolean;
  /** Target pacing window in the 20-minute defense, e.g. "00:00 - 00:35". */
  readonly targetTimeRange?: string;
  /** Key financial/legal concept chips shown under the spoken script for 1-click inline explanation. */
  readonly terms?: readonly string[];
}

/**
 * Glossary entry shown in the console search.
 */
export interface DemoTerm {
  /** Term as the presenter would say it, e.g. "Exigible hoy". */
  readonly term: string;
  /** Professional definition in one or two sentences. */
  readonly definition: string;
  /** Example with the demo figures. */
  readonly example?: string;
}
