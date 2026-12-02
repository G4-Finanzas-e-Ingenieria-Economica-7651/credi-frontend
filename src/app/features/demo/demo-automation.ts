import { DemoOp } from '../../core/demo/demo-protocol';
import { DEMO_SCRIPT } from './demo-script';
import { DemoLogin } from './demo-script.model';

/**
 * Autofill of the presenter script: ops the visible app tab runs when the console reaches an
 * action. Keyed by `<stepId>.<actionId>`. Selectors are `data-testid`s of the real components.
 *
 * Commit buttons (Guardar, Registrar compra, Cobrar, Generar listas, Iniciar sesión, Confirmar...)
 * are never clicked here: the presenter presses them (see `press` in the script). Clicks are only
 * used for openers, tabs, modality choices and list items.
 *
 * Actions that are not listed are manual on purpose: browser/DevTools actions (F12, back arrow,
 * F5), actions that happen in another tab (María refresh), logout, commit buttons that open a
 * panel with ids unknown at build time, and pure "point at the screen" beats.
 */

const FILTER_SETTLE_MS = 1500;
const LIST_RELOAD_MS = 700;

// ---------- Script lookups (values come from the script so the console and the autofill agree) ----------

function stepOf(stepId: string) {
  const step = DEMO_SCRIPT.find((s) => s.id === stepId);
  if (!step) {
    throw new Error(`Unknown demo step "${stepId}"`);
  }
  return step;
}

function fieldValue(stepId: string, actionId: string, label: string): string {
  const action = stepOf(stepId).actions.find((a) => a.id === actionId);
  const field = action?.fields?.find((f) => f.label === label);
  if (!field) {
    throw new Error(`Unknown demo field "${stepId}.${actionId}" / "${label}"`);
  }
  return field.value;
}

function loginOf(stepId: string): DemoLogin {
  const login = stepOf(stepId).login;
  if (!login) {
    throw new Error(`Demo step "${stepId}" has no login`);
  }
  return login;
}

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

// ---------- Op builders ----------

const navigate = (url: string): DemoOp => ({ op: 'navigate', url });
const waitFor = (testid: string, timeoutMs?: number): DemoOp => ({ op: 'waitFor', testid, timeoutMs });
const pause = (ms: number): DemoOp => ({ op: 'wait', ms });
const fill = (testid: string, value: string, field?: string, blur = false): DemoOp => ({
  op: 'fill',
  testid,
  value,
  field,
  blur,
});
const select = (testid: string, value: string, field?: string, optional = false): DemoOp => ({
  op: 'select',
  testid,
  value,
  field,
  optional,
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

// ---------- Reusable sequences ----------

/** Login screen: profile tab, user, password; "Recordar sesión" stays unchecked. */
function loginOps(stepId: string, actionId: string, profileTestid: string): readonly DemoOp[] {
  const login = loginOf(stepId);
  return [
    navigate('/login'),
    waitFor('login-identifier-input'),
    click(profileTestid, fieldLabel(stepId, actionId, 'Perfil')),
    fill('login-identifier-input', login.user, fieldLabel(stepId, actionId, 'Usuario o correo')),
    fill('login-password-input', login.password, fieldLabel(stepId, actionId, 'Contraseña')),
    check('login-remember-checkbox', false),
  ];
}

function fieldLabel(stepId: string, actionId: string, label: string): string {
  fieldValue(stepId, actionId, label);
  return label;
}

/** POS: opens the page and picks the client in the native select. */
function posClient(clientName: string): readonly DemoOp[] {
  return [
    navigate('/store/pos'),
    waitFor('pos-client-select'),
    select('pos-client-select', clientName, 'Cliente'),
  ];
}

/** POS: searches a product by code and adds it once (re-runs do not add it twice). */
function posProduct(code: string): readonly DemoOp[] {
  return [
    fill('pos-product-search-input', code, 'Buscar producto'),
    click(`pos-add-product-${code}`, 'Buscar producto', `pos-cart-item-${code}`),
  ];
}

/** Collections: opens the page, searches the client and picks it in the select. */
function collectionsClient(searchText: string, optionText: string): readonly DemoOp[] {
  return [
    navigate('/store/collections'),
    waitFor('collections-search-input'),
    fill('collections-search-input', searchText, 'Cliente a cobrar'),
    select('collections-client-select', optionText, 'Cliente a cobrar'),
  ];
}

function collectionsDate(actionId: string): readonly DemoOp[] {
  const label = 'Fecha de evaluación';
  return [
    waitFor('collections-payment-date-input'),
    fill(
      'collections-payment-date-input',
      isoDate(fieldValue('cobranza-detalle', actionId, label)),
      label,
    ),
  ];
}

/** Client form rate block (compensatory or moratory): type, period and value. */
function clientRate(
  prefix: 'comp' | 'mora',
  stepId: string,
  actionId: string,
  label: string,
): readonly DemoOp[] {
  const { type, period, value } = rateParts(fieldValue(stepId, actionId, label));
  return [
    select(`client-${prefix}-type-select`, type, label),
    select(`client-${prefix}-period-select`, period, label),
    fill(`client-${prefix}-value-input`, value, label, true),
  ];
}

// ---------- Automation ----------

/**
 * Ops by `<stepId>.<actionId>`. Every action of the script that has `fields` is listed here.
 */
export const DEMO_AUTOMATION: Readonly<Record<string, readonly DemoOp[]>> = {
  // Login screens (guest tab on /login)
  'login-tienda.perfiles': [navigate('/login'), waitFor('login-profile-store')],
  'login-tienda.credenciales': loginOps('login-tienda', 'credenciales', 'login-profile-store'),
  'portal-maria.pestana': [navigate('/login'), waitFor('login-profile-client')],
  'portal-maria.credenciales': loginOps('portal-maria', 'credenciales', 'login-profile-client'),
  'admin-sistema.login': loginOps('admin-sistema', 'login', 'login-profile-admin'),

  // Clients list
  'clientes-exigible-hoy.tarjetas': [
    navigate('/store/clients'),
    waitFor('client-card-CLI-001'),
    scrollTo('clients-list'),
  ],
  'clientes-exigible-hoy.filtros': [
    navigate('/store/clients'),
    click('clients-filter-CON_ATRASO'),
    pause(FILTER_SETTLE_MS),
    click('clients-filter-BLOQUEADO'),
    pause(FILTER_SETTLE_MS),
    click('clients-filter-TODOS'),
  ],

  // New client form: BCRP caps and nominal rate
  'nuevo-cliente-topes-bcrp.dni': [
    navigate('/store/clients/new'),
    fill(
      'client-doc-number-input',
      fieldValue('nuevo-cliente-topes-bcrp', 'dni', 'DNI / CE'),
      'DNI / CE',
      true,
    ),
  ],
  'nuevo-cliente-topes-bcrp.tope-compensatorio': [
    navigate('/store/clients/new'),
    ...clientRate('comp', 'nuevo-cliente-topes-bcrp', 'tope-compensatorio', 'Tasa compensatoria'),
  ],
  'nuevo-cliente-topes-bcrp.tope-moratorio': [
    navigate('/store/clients/new'),
    ...clientRate('mora', 'nuevo-cliente-topes-bcrp', 'tope-moratorio', 'Tasa moratoria'),
  ],
  'nuevo-cliente-topes-bcrp.tasa-nominal': [
    navigate('/store/clients/new'),
    ...clientRate('comp', 'nuevo-cliente-topes-bcrp', 'tasa-nominal', 'Tasa compensatoria'),
    select(
      'client-comp-cap-select',
      fieldValue('nuevo-cliente-topes-bcrp', 'tasa-nominal', 'Capitalización'),
      'Capitalización',
    ),
  ],

  // Elena's conditions (open the edit form and show the rates block)
  'elena-tasa-nominal.abrir': [
    navigate('/store/clients'),
    click('client-edit-link-CLI-004'),
    waitFor('client-comp-type-select'),
  ],
  'elena-tasa-nominal.tasas': [waitFor('client-rates-section'), scrollTo('client-rates-section')],

  // Catalog
  'catalogo-doble-precio.ele-003': [
    navigate('/store/catalog'),
    fill('catalog-search-input', fieldValue('catalogo-doble-precio', 'ele-003', 'Buscar'), 'Buscar'),
  ],
  'catalogo-doble-precio.can-001': [
    navigate('/store/catalog'),
    fill('catalog-search-input', fieldValue('catalogo-doble-precio', 'can-001', 'Buscar'), 'Buscar'),
  ],

  // POS: blocks
  'pos-bloqueos.carlos': [
    ...posClient(fieldValue('pos-bloqueos', 'carlos', 'Cliente')),
    ...posProduct(fieldValue('pos-bloqueos', 'carlos', 'Buscar producto')),
  ],
  'pos-bloqueos.cantidad': [
    fill(
      'pos-cart-qty-input-ELE-003',
      fieldValue('pos-bloqueos', 'cantidad', 'Cantidad (fila del carrito)'),
      'Cantidad (fila del carrito)',
      true,
    ),
  ],
  'pos-bloqueos.cancelar': [
    fill(
      'pos-cart-qty-input-ELE-003',
      fieldValue('pos-bloqueos', 'cancelar', 'Cantidad (fila del carrito)'),
      'Cantidad (fila del carrito)',
      true,
    ),
  ],
  'pos-bloqueos.jorge': [
    navigate('/store/pos'),
    waitFor('pos-client-select'),
    select('pos-client-select', fieldValue('pos-bloqueos', 'jorge', 'Cliente'), 'Cliente'),
  ],

  // POS: installment purchase
  'pos-compra-en-cuotas.carrito': [
    ...posClient(fieldValue('pos-compra-en-cuotas', 'carrito', 'Cliente')),
    ...posProduct(fieldValue('pos-compra-en-cuotas', 'carrito', 'Buscar producto')),
  ],
  'pos-compra-en-cuotas.cuotas': [
    click('pos-modality-installments', 'Modalidad de pago'),
    select(
      'pos-installments-select',
      `${fieldValue('pos-compra-en-cuotas', 'cuotas', 'Numero de cuotas')} cuotas`,
      'Numero de cuotas',
    ),
    check('pos-grace-toggle', true, 'Aplicar periodo de gracia hasta pago del ciclo'),
  ],
  'pos-compra-en-cuotas.auditoria': [
    waitFor('pos-installment-audit-summary'),
    scrollTo('pos-installment-audit-summary'),
  ],
  'pos-compra-en-cuotas.cronograma': [
    waitFor('pos-audit-schedule-toggle'),
    scrollTo('pos-audit-schedule-toggle'),
  ],

  // Simulator
  'simulador-motor-local.parametros': [
    navigate('/store/simulator'),
    waitFor('simulator-client-select'),
    select(
      'simulator-client-select',
      fieldValue('simulador-motor-local', 'parametros', 'Cliente'),
      'Cliente',
    ),
    waitFor('simulator-rate-type-select'),
    select(
      'simulator-rate-type-select',
      rateParts(fieldValue('simulador-motor-local', 'parametros', 'Tipo tasa · Plazo tasa · Tasa (%)')).type,
      'Tipo tasa · Plazo tasa · Tasa (%)',
    ),
    select(
      'simulator-rate-period-select',
      rateParts(fieldValue('simulador-motor-local', 'parametros', 'Tipo tasa · Plazo tasa · Tasa (%)')).period,
      'Tipo tasa · Plazo tasa · Tasa (%)',
    ),
    fill(
      'simulator-rate-percent-input',
      rateParts(fieldValue('simulador-motor-local', 'parametros', 'Tipo tasa · Plazo tasa · Tasa (%)')).value,
      'Tipo tasa · Plazo tasa · Tasa (%)',
    ),
    fill('simulator-amount-input', fieldValue('simulador-motor-local', 'parametros', 'Monto'), 'Monto'),
    select(
      'simulator-installments-select',
      fieldValue('simulador-motor-local', 'parametros', 'Cuotas'),
      'Cuotas',
    ),
    check('simulator-grace-toggle', false, 'Aplicar dias de gracia del ciclo'),
  ],

  // Offline sale (the presenter turns the network off in DevTools first)
  'modo-sin-conexion.venta': [
    ...posClient(fieldValue('modo-sin-conexion', 'venta', 'Cliente')),
    ...posProduct(fieldValue('modo-sin-conexion', 'venta', 'Buscar producto')),
    click('pos-modality-single', 'Modalidad de pago'),
  ],

  // Cutoff lists
  'listas-al-corte.ciclo-luis': [
    navigate('/store/cutoffs'),
    waitFor('cutoffs-cycle-select'),
    select('cutoffs-cycle-select', '2026-12-02', undefined, true),
  ],
  'listas-al-corte.ciclo-maria': [
    navigate('/store/cutoffs'),
    waitFor('cutoffs-cycle-select'),
    select('cutoffs-cycle-select', '2026-11-17'),
    pause(LIST_RELOAD_MS),
    waitFor('cutoff-row-CLI-001'),
    click('cutoff-row-CLI-001'),
  ],

  // Account statement
  'estado-de-cuenta.maria': [
    navigate('/store/accounts'),
    waitFor('account-client-select'),
    select(
      'account-client-select',
      fieldValue('estado-de-cuenta', 'maria', 'Cliente consultado'),
      'Cliente consultado',
    ),
  ],

  // Collections
  'cobranza-detalle.maria': collectionsClient(
    fieldValue('cobranza-detalle', 'maria', 'Cliente a cobrar'),
    fieldValue('cobranza-detalle', 'maria', 'Cliente a cobrar'),
  ),
  'cobranza-detalle.imputacion': [
    waitFor('collections-imputation-card'),
    scrollTo('collections-imputation-card'),
  ],
  'cobranza-detalle.puntual': collectionsDate('puntual'),
  'cobranza-detalle.tarde': collectionsDate('tarde'),
  'cobranza-detalle.hoy': collectionsDate('hoy'),

  'cobro-maria.medio': [click('collections-method-YAPE_PLIN', 'Medio de pago')],
  'cobro-maria.operacion': [
    fill(
      'collections-operation-input',
      fieldValue('cobro-maria', 'operacion', 'N.º de operación'),
      'N.º de operación',
    ),
  ],

  'jorge-tasas-pactadas.total': collectionsClient(
    fieldValue('jorge-tasas-pactadas', 'total', 'Cliente a cobrar'),
    fieldValue('jorge-tasas-pactadas', 'total', 'Cliente a cobrar'),
  ),
  'jorge-tasas-pactadas.editar': [
    navigate('/store/clients/33333333-3333-4333-8333-000000000003/edit'),
    waitFor('client-comp-value-input'),
    fill(
      'client-comp-value-input',
      fieldValue('jorge-tasas-pactadas', 'editar', 'Tasa compensatoria'),
      'Tasa compensatoria',
      true,
    ),
    fill(
      'client-mora-value-input',
      fieldValue('jorge-tasas-pactadas', 'editar', 'Tasa moratoria'),
      'Tasa moratoria',
      true,
    ),
  ],
  'jorge-tasas-pactadas.volver': collectionsClient(
    fieldValue('jorge-tasas-pactadas', 'volver', 'Cliente a cobrar'),
    fieldValue('jorge-tasas-pactadas', 'volver', 'Cliente a cobrar'),
  ),

  // Early settlement
  'pago-anticipado.compra-carlos': [
    ...posClient(fieldValue('pago-anticipado', 'compra-carlos', 'Cliente')),
    ...posProduct(fieldValue('pago-anticipado', 'compra-carlos', 'Buscar producto')),
    click('pos-modality-single', 'Modalidad de pago'),
  ],
  'pago-anticipado.cobrar-carlos': collectionsClient(
    fieldValue('pago-anticipado', 'cobrar-carlos', 'Cliente a cobrar'),
    fieldValue('pago-anticipado', 'cobrar-carlos', 'Cliente a cobrar'),
  ),
  'pago-anticipado.elena': collectionsClient(
    fieldValue('pago-anticipado', 'elena', 'Cliente a cobrar'),
    fieldValue('pago-anticipado', 'elena', 'Cliente a cobrar'),
  ),

  // Store affiliation (signed-out tab)
  'afiliacion-tienda.datos': [
    navigate('/afiliar-tienda'),
    waitFor('affiliation-ruc-input'),
    fill('affiliation-ruc-input', fieldValue('afiliacion-tienda', 'datos', 'RUC'), 'RUC'),
    select('affiliation-category-select', fieldValue('afiliacion-tienda', 'datos', 'Rubro o giro'), 'Rubro o giro'),
    fill(
      'affiliation-legal-name-input',
      fieldValue('afiliacion-tienda', 'datos', 'Razón social'),
      'Razón social',
    ),
    fill(
      'affiliation-commercial-name-input',
      fieldValue('afiliacion-tienda', 'datos', 'Nombre comercial'),
      'Nombre comercial',
    ),
    fill(
      'affiliation-address-input',
      fieldValue('afiliacion-tienda', 'datos', 'Dirección del local'),
      'Dirección del local',
    ),
    fill(
      'affiliation-owner-name-input',
      fieldValue('afiliacion-tienda', 'datos', 'Nombre completo del titular'),
      'Nombre completo del titular',
    ),
    fill('affiliation-owner-dni-input', fieldValue('afiliacion-tienda', 'datos', 'DNI del titular'), 'DNI del titular'),
    fill('affiliation-phone-input', fieldValue('afiliacion-tienda', 'datos', 'Celular de contacto'), 'Celular de contacto'),
    fill(
      'affiliation-owner-email-input',
      fieldValue('afiliacion-tienda', 'datos', 'Correo del administrador'),
      'Correo del administrador',
    ),
  ],

  // Platform admin
  'admin-sistema.tiendas': [
    navigate('/admin/stores'),
    waitFor('admin-affiliations-section'),
    scrollTo('admin-affiliations-section'),
  ],
  'admin-sistema.topes': [navigate('/admin/rate-caps'), waitFor('rate-caps-list')],
  'admin-sistema.auditoria': [navigate('/admin/users'), waitFor('users-list')],
};
