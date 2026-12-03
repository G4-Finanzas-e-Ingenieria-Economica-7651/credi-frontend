import { DemoFillOp, DemoOp } from '../../core/demo/demo-protocol';
import { DEMO_SCRIPT } from './demo-script';
import { DemoLogin, DemoStep } from './demo-script.model';

/**
 * Backup autofill of the presenter script: ops the visible app tab runs ONLY when the presenter
 * explicitly clicks "Auto-llenar (respaldo)" (or "Abrir vista en pestaña" for route navigation).
 * Keyed by `<stepId>.<actionId>`. Selectors are `data-testid`s of the real components.
 *
 * Commit buttons (Guardar, Registrar compra, Cobrar, Actualizar corte, Iniciar sesión, Confirmar...)
 * are never clicked here: the presenter presses them (see `press` in the script).
 */

/** Converts "28/11/2026" (as shown to the presenter) into the ISO value of a date input. */
function isoDate(ddmmyyyy: string): string {
  const [day, month, year] = ddmmyyyy.split('/');
  return `${year}-${month}-${day}`;
}

/** Splits "Efectiva · Anual · 500" into its type, period and value. */
function rateParts(text: string): { type: string; period: string; value: string } {
  const [type, period, value] = text.split(' · ');
  return { type, period, value };
}

const navigate = (url: string): DemoOp => ({ op: 'navigate', url });
const waitFor = (testid: string, timeoutMs?: number): DemoOp => ({ op: 'waitFor', testid, timeoutMs });
const fill = (testid: string, value: string, field?: string, blur = false): DemoFillOp => ({
  op: 'fill',
  testid,
  value,
  field,
  blur,
});
const select = (testid: string, value: string, field: string): DemoOp => ({
  op: 'select',
  testid,
  value,
  field,
});
const check = (testid: string, checked: boolean, field?: string): DemoOp => ({
  op: 'check',
  testid,
  checked,
  field,
});
const click = (testid: string, field?: string, skipIfPresent?: string): DemoOp => ({
  op: 'click',
  testid,
  field,
  skipIfPresent,
});
const scrollTo = (testid: string): DemoOp => ({ op: 'scrollTo', testid });
const open = (url: string, testid: string): readonly DemoOp[] => [navigate(url), waitFor(testid)];

/**
 * Builds the backup autofill map keyed by `<stepId>.<actionId>` from the resolved script steps.
 */
export function buildDemoAutomation(steps: readonly DemoStep[]): Readonly<Record<string, readonly DemoOp[]>> {
  const stepOf = (stepId: string): DemoStep => {
    const step = steps.find((s) => s.id === stepId);
    if (!step) {
      throw new Error(`Unknown demo step "${stepId}"`);
    }
    return step;
  };

  const fieldValue = (stepId: string, actionId: string, label: string): string => {
    const action = stepOf(stepId).actions.find((a) => a.id === actionId);
    const field = action?.fields?.find((f) => f.label === label);
    if (!field) {
      throw new Error(`Unknown demo field "${stepId}.${actionId}" / "${label}"`);
    }
    return field.value;
  };

  const loginOf = (stepId: string): DemoLogin => {
    const login = stepOf(stepId).login;
    if (!login) {
      throw new Error(`Demo step "${stepId}" has no login`);
    }
    return login;
  };

  const fieldLabel = (stepId: string, actionId: string, label: string): string => {
    fieldValue(stepId, actionId, label);
    return label;
  };

  const loginOps = (stepId: string, actionId: string, profileTestid: string): readonly DemoOp[] => {
    const login = loginOf(stepId);
    return [
      waitFor('login-identifier-input'),
      click(profileTestid, fieldLabel(stepId, actionId, 'Perfil')),
      { op: 'wait', ms: 100 },
      {
        ...fill('login-identifier-input', login.user, fieldLabel(stepId, actionId, 'Usuario o correo')),
        verify: true,
      },
      {
        ...fill('login-password-input', login.password, fieldLabel(stepId, actionId, 'Contraseña')),
        verify: true,
      },
      check('login-remember-checkbox', false),
    ];
  };

  const posClient = (stepId: string, actionId: string): readonly DemoOp[] => [
    waitFor('pos-client-select'),
    select('pos-client-select', fieldValue(stepId, actionId, 'Cliente'), 'Cliente'),
  ];

  const posProduct = (stepId: string, actionId: string): readonly DemoOp[] => {
    const code = fieldValue(stepId, actionId, 'Buscar producto');
    return [
      waitFor('pos-product-search-input'),
      fill('pos-product-search-input', code, 'Buscar producto'),
      click(`pos-add-product-${code}`, 'Buscar producto', `pos-cart-item-${code}`),
      waitFor(`pos-cart-item-${code}`),
    ];
  };

  const collectionsClient = (dni: string, optionText: string, resultTestid: string): readonly DemoOp[] => {
    const field = 'Cliente a cobrar';
    return [
      waitFor('collections-search-input'),
      { op: 'fill', testid: 'collections-search-input', value: dni, field, instant: true },
      select('collections-client-select', optionText, field),
      waitFor(resultTestid),
    ];
  };

  const clientRate = (
    prefix: 'comp' | 'mora',
    stepId: string,
    actionId: string,
    label: string,
  ): readonly DemoOp[] => {
    const { type, period, value } = rateParts(fieldValue(stepId, actionId, label));
    return [
      waitFor(`client-${prefix}-type-select`),
      select(`client-${prefix}-type-select`, type, label),
      select(`client-${prefix}-period-select`, period, label),
      fill(`client-${prefix}-value-input`, value, label, true),
    ];
  };

  const simulatorRate = (stepId: string, actionId: string): readonly DemoOp[] => {
    const label = 'Tipo tasa · Plazo tasa · Tasa (%)';
    const { type, period, value } = rateParts(fieldValue(stepId, actionId, label));
    return [
      waitFor('simulator-rate-type-select'),
      select('simulator-rate-type-select', type, label),
      select('simulator-rate-period-select', period, label),
      fill('simulator-rate-percent-input', value, label),
    ];
  };

  const cutoffCycle = (stepId: string, actionId: string): readonly DemoOp[] => [
    waitFor('cutoffs-cycle-select'),
    select('cutoffs-cycle-select', isoDate(fieldValue(stepId, actionId, 'Corte')), 'Corte'),
    waitFor('cutoffs-cycle-select'),
  ];

  const cutoffDetail = (clientCode: string): readonly DemoOp[] => {
    const row = `cutoff-row-${clientCode}`;
    return [waitFor(row), click(row), waitFor('cutoff-detail-card'), scrollTo('cutoff-detail-card')];
  };

  return {
    // Paso 01: Login Tienda
    'paso-01.abrir': open('/login', 'login-profile-store'),
    'paso-01.credenciales': loginOps('paso-01', 'credenciales', 'login-profile-store'),

    // Paso 02: Cartera y Exigible hoy
    'paso-02.abrir': open('/store/clients', 'client-card-CLI-001'),
    'paso-02.con-atraso': [
      waitFor('clients-filter-CON_ATRASO'),
      click('clients-filter-CON_ATRASO'),
      waitFor('client-card-CLI-001'),
    ],

    // Paso 03: Elena tasa nominal y tope BCRP
    'paso-03.abrir': open('/store/clients/33333333-3333-4333-8333-000000000004/edit', 'client-comp-type-select'),
    'paso-03.tasas': [waitFor('client-rates-section'), scrollTo('client-rates-section')],

    // Paso 04: Catálogo con doble precio y fotos
    'paso-04.abrir': open('/store/catalog', 'catalog-search-input'),
    'paso-04.can-001': [
      waitFor('catalog-search-input'),
      fill('catalog-search-input', fieldValue('paso-04', 'can-001', 'Buscar'), 'Buscar'),
    ],

    // Paso 05: Venta en 3 cuotas con gracia total
    'paso-05.abrir': open('/store/pos', 'pos-client-select'),
    'paso-05.cliente': posClient('paso-05', 'cliente'),
    'paso-05.producto': [
      ...posProduct('paso-05', 'producto'),
      waitFor('pos-modality-installments'),
      click('pos-modality-installments', 'Modalidad de pago'),
      waitFor('pos-installments-select'),
      select(
        'pos-installments-select',
        `${fieldValue('paso-05', 'producto', 'Numero de cuotas')} cuotas`,
        'Numero de cuotas',
      ),
      waitFor('pos-grace-toggle'),
      check(
        'pos-grace-toggle',
        fieldValue('paso-05', 'producto', 'Aplicar periodo de gracia hasta pago del ciclo') === 'Sí',
        'Aplicar periodo de gracia hasta pago del ciclo',
      ),
      waitFor('pos-installment-audit-summary'),
    ],
    'paso-05.auditoria': [
      waitFor('pos-audit-schedule-toggle'),
      click('pos-audit-schedule-toggle', undefined, 'pos-audit-schedule-table'),
      waitFor('pos-audit-schedule-table'),
      scrollTo('pos-audit-schedule-table'),
    ],
    'paso-05.registrar': [waitFor('pos-purchase-success'), scrollTo('pos-purchase-success')],

    // Paso 06: Listas al corte en vivo
    'paso-06.abrir': open('/store/cutoffs', 'cutoffs-cycle-select'),
    'paso-06.ciclo-luis': cutoffCycle('paso-06', 'ciclo-luis'),
    'paso-06.ciclo-maria': [...cutoffCycle('paso-06', 'ciclo-maria'), ...cutoffDetail('CLI-001')],

    // Paso 07: Estado de cuenta de María
    'paso-07.abrir': open('/store/accounts', 'account-client-select'),
    'paso-07.maria': [
      waitFor('account-client-select'),
      select(
        'account-client-select',
        fieldValue('paso-07', 'maria', 'Cliente consultado'),
        'Cliente consultado',
      ),
      waitFor('account-total-due'),
    ],

    // Paso 08: Portal de María
    'paso-08.pestana': open('/login', 'login-profile-client'),
    'paso-08.credenciales': loginOps('paso-08', 'credenciales', 'login-profile-client'),

    // Paso 09: Cobrar a María por Yape
    'paso-09.abrir': open('/store/collections', 'collections-search-input'),
    'paso-09.maria': collectionsClient(
      '72819043',
      fieldValue('paso-09', 'maria', 'Cliente a cobrar'),
      'collections-imputation-card',
    ),
    'paso-09.yape': [
      waitFor('collections-method-YAPE_PLIN'),
      click('collections-method-YAPE_PLIN', 'Medio de pago'),
      waitFor('collections-operation-input'),
      fill(
        'collections-operation-input',
        fieldValue('paso-09', 'yape', 'N.º de operación'),
        'N.º de operación',
      ),
    ],

    // Paso 10: Pago anticipado de Elena (Plin)
    'paso-10.elena': [
      ...collectionsClient(
        '46829105',
        fieldValue('paso-10', 'elena', 'Cliente a cobrar'),
        'collections-early-settlement-section',
      ),
      scrollTo('collections-early-settlement-section'),
    ],
    'paso-10.liquidar': [
      waitFor('collections-early-method-YAPE_PLIN'),
      click('collections-early-method-YAPE_PLIN', 'Medio de pago'),
      waitFor('collections-early-operation-input'),
      fill(
        'collections-early-operation-input',
        fieldValue('paso-10', 'liquidar', 'N.º de operación'),
        'N.º de operación',
      ),
    ],

    // Paso 11: Simulador financiero exacto
    'paso-11.abrir': open('/store/simulator', 'simulator-client-select'),
    'paso-11.calcular': [
      ...simulatorRate('paso-11', 'calcular'),
      waitFor('simulator-amount-input'),
      fill('simulator-amount-input', fieldValue('paso-11', 'calcular', 'Monto'), 'Monto'),
      waitFor('simulator-installments-select'),
      select('simulator-installments-select', fieldValue('paso-11', 'calcular', 'Cuotas'), 'Cuotas'),
      waitFor('simulator-grace-toggle'),
      check(
        'simulator-grace-toggle',
        fieldValue('paso-11', 'calcular', 'Aplicar dias de gracia del ciclo') === 'Sí',
        'Aplicar dias de gracia del ciclo',
      ),
      waitFor('simulator-schedule-list'),
    ],

    // Paso 12: Panel Admin (Topes BCRP y Auditoría)
    'paso-12.login': loginOps('paso-12', 'login', 'login-profile-admin'),
    'paso-12.topes': open('/admin/rate-caps', 'rate-caps-list'),
    'paso-12.auditoria': open('/admin/audit', 'audit-filter-btn'),

    // Extra 1: Validaciones y topes BCRP
    'extra-validaciones-bcrp.abrir': open('/store/clients/new', 'client-doc-number-input'),
    'extra-validaciones-bcrp.dni': [
      waitFor('client-doc-number-input'),
      fill(
        'client-doc-number-input',
        fieldValue('extra-validaciones-bcrp', 'dni', 'DNI / CE'),
        'DNI / CE',
        true,
      ),
    ],
    'extra-validaciones-bcrp.tope-compensatorio': clientRate(
      'comp',
      'extra-validaciones-bcrp',
      'tope-compensatorio',
      'Tasa compensatoria',
    ),
    'extra-validaciones-bcrp.tope-moratorio': clientRate(
      'mora',
      'extra-validaciones-bcrp',
      'tope-moratorio',
      'Tasa moratoria',
    ),

    // Extra 2: Jorge tasas pactadas históricas
    'extra-jorge-tasas.abrir': open('/store/collections', 'collections-search-input'),
    'extra-jorge-tasas.total': collectionsClient(
      '10928374',
      fieldValue('extra-jorge-tasas', 'total', 'Cliente a cobrar'),
      'collections-imputation-card',
    ),
    'extra-jorge-tasas.editar': open(
      '/store/clients/33333333-3333-4333-8333-000000000003/edit',
      'client-comp-value-input',
    ),
    'extra-jorge-tasas.tasas': [
      waitFor('client-comp-value-input'),
      fill(
        'client-comp-value-input',
        fieldValue('extra-jorge-tasas', 'tasas', 'Tasa compensatoria'),
        'Tasa compensatoria',
        true,
      ),
      waitFor('client-mora-value-input'),
      fill(
        'client-mora-value-input',
        fieldValue('extra-jorge-tasas', 'tasas', 'Tasa moratoria'),
        'Tasa moratoria',
        true,
      ),
    ],
    'extra-jorge-tasas.volver': open('/store/collections', 'collections-search-input'),
    'extra-jorge-tasas.jorge': collectionsClient(
      '10928374',
      fieldValue('extra-jorge-tasas', 'jorge', 'Cliente a cobrar'),
      'collections-imputation-card',
    ),

    // Extra 3: Bloqueo POS por línea y mora
    'extra-bloqueo-linea.abrir': open('/store/pos', 'pos-client-select'),
    'extra-bloqueo-linea.carlos': [
      ...posClient('extra-bloqueo-linea', 'carlos'),
      waitFor('pos-client-available'),
    ],
    'extra-bloqueo-linea.exceso': [
      ...posProduct('extra-bloqueo-linea', 'exceso'),
      fill(
        'pos-cart-qty-input-ELE-003',
        fieldValue('extra-bloqueo-linea', 'exceso', 'Cantidad (fila del carrito)'),
        'Cantidad (fila del carrito)',
        true,
      ),
      waitFor('pos-validation-rejected'),
      scrollTo('pos-submit-btn'),
    ],
    'extra-bloqueo-linea.jorge': [
      ...posClient('extra-bloqueo-linea', 'jorge'),
      waitFor('pos-client-blocked-alert'),
    ],

    // Extra 4: Modo sin conexión
    'extra-sin-conexion.abrir': open('/store/pos', 'pos-client-select'),
    'extra-sin-conexion.cliente': posClient('extra-sin-conexion', 'cliente'),
    'extra-sin-conexion.encolar': [
      ...posProduct('extra-sin-conexion', 'encolar'),
      waitFor('pos-modality-single'),
      click('pos-modality-single', 'Modalidad de pago'),
    ],
  };
}

/**
 * Backup autofill ops by `<stepId>.<actionId>`. Every action of the script that has `fields` is listed here.
 */
export const DEMO_AUTOMATION: Readonly<Record<string, readonly DemoOp[]>> = buildDemoAutomation(DEMO_SCRIPT);
