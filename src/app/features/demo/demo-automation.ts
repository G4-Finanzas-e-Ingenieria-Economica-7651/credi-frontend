import { DemoFillOp, DemoOp } from '../../core/demo/demo-protocol';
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
 * Actions that are not listed are manual on purpose: browser/DevTools actions (F12,
 * F5), actions that happen in another tab (María refresh), logout, commit buttons that open a
 * panel with ids unknown at build time, and pure "point at the screen" beats.
 */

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

// ---------- Reusable sequences ----------

/** Login screen: profile tab, user, password; "Recordar sesión" stays unchecked. */
function loginOps(stepId: string, actionId: string, profileTestid: string): readonly DemoOp[] {
  const login = loginOf(stepId);
  return [
    waitFor('login-identifier-input'),
    click(profileTestid, fieldLabel(stepId, actionId, 'Perfil')),
    // Let the profile click render before typing into the form.
    { op: 'wait', ms: 100 },
    { ...fill('login-identifier-input', login.user, fieldLabel(stepId, actionId, 'Usuario o correo')), verify: true },
    { ...fill('login-password-input', login.password, fieldLabel(stepId, actionId, 'Contraseña')), verify: true },
    check('login-remember-checkbox', false),
  ];
}

function fieldLabel(stepId: string, actionId: string, label: string): string {
  fieldValue(stepId, actionId, label);
  return label;
}

/** POS: picks the client in the native select. */
function posClient(stepId: string, actionId: string): readonly DemoOp[] {
  return [
    waitFor('pos-client-select'),
    select('pos-client-select', fieldValue(stepId, actionId, 'Cliente'), 'Cliente'),
  ];
}

/** POS: searches a product by code and adds it once (re-runs do not add it twice). */
function posProduct(stepId: string): readonly DemoOp[] {
  const code = fieldValue(stepId, 'producto', 'Buscar producto');
  return [
    waitFor('pos-product-search-input'),
    fill('pos-product-search-input', code, 'Buscar producto'),
    click(`pos-add-product-${code}`, 'Buscar producto', `pos-cart-item-${code}`),
    waitFor(`pos-cart-item-${code}`),
  ];
}

/** Search by full DNI so partial matches cannot trigger a load for a different client. */
function collectionsClient(dni: string, optionText: string, resultTestid: string): readonly DemoOp[] {
  const field = 'Cliente a cobrar';
  return [
    waitFor('collections-search-input'),
    { op: 'fill', testid: 'collections-search-input', value: dni, field, instant: true },
    select('collections-client-select', optionText, field),
    waitFor(resultTestid),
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
    waitFor(`client-${prefix}-type-select`),
    select(`client-${prefix}-type-select`, type, label),
    select(`client-${prefix}-period-select`, period, label),
    fill(`client-${prefix}-value-input`, value, label, true),
  ];
}

function simulatorRate(): readonly DemoOp[] {
  const label = 'Tipo tasa · Plazo tasa · Tasa (%)';
  const { type, period, value } = rateParts(fieldValue('simulador-motor-local', 'tasa', label));
  return [
    waitFor('simulator-rate-type-select'),
    select('simulator-rate-type-select', type, label),
    select('simulator-rate-period-select', period, label),
    fill('simulator-rate-percent-input', value, label),
  ];
}

function cutoffCycle(actionId: string): readonly DemoOp[] {
  return [
    waitFor('cutoffs-cycle-select'),
    select('cutoffs-cycle-select', isoDate(fieldValue('listas-al-corte', actionId, 'Corte')), 'Corte'),
    waitFor('cutoffs-cycle-select'),
  ];
}

function cutoffDetail(clientCode: string): readonly DemoOp[] {
  const row = `cutoff-row-${clientCode}`;
  return [waitFor(row), click(row), waitFor('cutoff-detail-card'), scrollTo('cutoff-detail-card')];
}

// ---------- Automation ----------

/**
 * Ops by `<stepId>.<actionId>`. Every action of the script that has `fields` is listed here.
 */
export const DEMO_AUTOMATION: Readonly<Record<string, readonly DemoOp[]>> = {
  // Login screens (guest tab on /login)
  'login-tienda.perfiles': open('/login', 'login-profile-store'),
  'login-tienda.credenciales': loginOps('login-tienda', 'credenciales', 'login-profile-store'),
  'portal-maria.pestana': open('/login', 'login-profile-client'),
  'portal-maria.credenciales': loginOps('portal-maria', 'credenciales', 'login-profile-client'),
  'admin-sistema.abrir': open('/login', 'login-profile-admin'),
  'admin-sistema.login': loginOps('admin-sistema', 'login', 'login-profile-admin'),

  // Clients list
  'clientes-exigible-hoy.tarjetas': open('/store/clients', 'client-card-CLI-001'),
  'clientes-exigible-hoy.con-atraso': [
    waitFor('clients-filter-CON_ATRASO'),
    click('clients-filter-CON_ATRASO'),
    waitFor('client-card-CLI-001'),
  ],
  'clientes-exigible-hoy.bloqueados': [
    waitFor('clients-filter-BLOQUEADO'),
    click('clients-filter-BLOQUEADO'),
    waitFor('client-card-CLI-003'),
  ],
  'clientes-exigible-hoy.todos': [
    waitFor('clients-filter-TODOS'),
    click('clients-filter-TODOS'),
    waitFor('clients-list'),
  ],

  // New client form: BCRP caps and nominal rate
  'nuevo-cliente-topes-bcrp.abrir': open('/store/clients/new', 'client-doc-number-input'),
  'nuevo-cliente-topes-bcrp.dni': [
    waitFor('client-doc-number-input'),
    fill(
      'client-doc-number-input',
      fieldValue('nuevo-cliente-topes-bcrp', 'dni', 'DNI / CE'),
      'DNI / CE',
      true,
    ),
  ],
  'nuevo-cliente-topes-bcrp.tope-compensatorio':
    clientRate('comp', 'nuevo-cliente-topes-bcrp', 'tope-compensatorio', 'Tasa compensatoria'),
  'nuevo-cliente-topes-bcrp.tope-moratorio':
    clientRate('mora', 'nuevo-cliente-topes-bcrp', 'tope-moratorio', 'Tasa moratoria'),
  'nuevo-cliente-topes-bcrp.tasa-nominal': [
    ...clientRate('comp', 'nuevo-cliente-topes-bcrp', 'tasa-nominal', 'Tasa compensatoria'),
    select(
      'client-comp-cap-select',
      fieldValue('nuevo-cliente-topes-bcrp', 'tasa-nominal', 'Capitalización'),
      'Capitalización',
    ),
  ],
  'nuevo-cliente-topes-bcrp.salir': open('/store/clients', 'clients-list'),

  // Elena's conditions (open the edit form and show the rates block)
  'elena-tasa-nominal.abrir': [
    click('client-edit-link-CLI-004', undefined, 'client-rates-section'),
    waitFor('client-comp-type-select'),
  ],
  'elena-tasa-nominal.tasas': [waitFor('client-rates-section'), scrollTo('client-rates-section')],
  'elena-tasa-nominal.salir': open('/store/clients', 'clients-list'),

  // Catalog
  'catalogo-doble-precio.abrir': open('/store/catalog', 'catalog-search-input'),
  'catalogo-doble-precio.ele-003': [
    waitFor('catalog-search-input'),
    fill('catalog-search-input', fieldValue('catalogo-doble-precio', 'ele-003', 'Buscar'), 'Buscar'),
  ],
  'catalogo-doble-precio.can-001': [
    waitFor('catalog-search-input'),
    fill('catalog-search-input', fieldValue('catalogo-doble-precio', 'can-001', 'Buscar'), 'Buscar'),
  ],

  // POS: blocks
  'pos-bloqueos.abrir': open('/store/pos', 'pos-client-select'),
  'pos-bloqueos.carlos': [
    ...posClient('pos-bloqueos', 'carlos'),
    waitFor('pos-client-available'),
  ],
  'pos-bloqueos.producto': posProduct('pos-bloqueos'),
  'pos-bloqueos.cantidad': [
    waitFor('pos-cart-item-ELE-003'),
    fill(
      'pos-cart-qty-input-ELE-003',
      fieldValue('pos-bloqueos', 'cantidad', 'Cantidad (fila del carrito)'),
      'Cantidad (fila del carrito)',
      true,
    ),
    waitFor('pos-validation-rejected'),
    scrollTo('pos-submit-btn'),
  ],
  'pos-bloqueos.cantidad-uno': [
    waitFor('pos-cart-item-ELE-003'),
    fill(
      'pos-cart-qty-input-ELE-003',
      fieldValue('pos-bloqueos', 'cantidad-uno', 'Cantidad (fila del carrito)'),
      'Cantidad (fila del carrito)',
      true,
    ),
  ],
  'pos-bloqueos.jorge': [
    ...posClient('pos-bloqueos', 'jorge'),
    waitFor('pos-client-blocked-alert'),
  ],

  // POS: installment purchase
  'pos-compra-en-cuotas.cliente': posClient('pos-compra-en-cuotas', 'cliente'),
  'pos-compra-en-cuotas.producto': posProduct('pos-compra-en-cuotas'),
  'pos-compra-en-cuotas.modalidad': [
    waitFor('pos-modality-installments'),
    click('pos-modality-installments', 'Modalidad de pago'),
    waitFor('pos-installments-select'),
  ],
  'pos-compra-en-cuotas.cuotas': [
    waitFor('pos-installments-select'),
    select(
      'pos-installments-select',
      `${fieldValue('pos-compra-en-cuotas', 'cuotas', 'Numero de cuotas')} cuotas`,
      'Numero de cuotas',
    ),
  ],
  'pos-compra-en-cuotas.gracia': [
    waitFor('pos-grace-toggle'),
    check(
      'pos-grace-toggle',
      fieldValue('pos-compra-en-cuotas', 'gracia', 'Aplicar periodo de gracia hasta pago del ciclo') === 'Sí',
      'Aplicar periodo de gracia hasta pago del ciclo',
    ),
    waitFor('pos-installment-audit-summary'),
  ],
  'pos-compra-en-cuotas.auditoria': [
    waitFor('pos-installment-audit-summary'),
    scrollTo('pos-installment-audit-summary'),
  ],
  'pos-compra-en-cuotas.cronograma': [
    waitFor('pos-audit-schedule-toggle'),
    click('pos-audit-schedule-toggle', undefined, 'pos-audit-schedule-table'),
    waitFor('pos-audit-schedule-table'),
    scrollTo('pos-audit-schedule-table'),
  ],
  'pos-compra-en-cuotas.ticket': [waitFor('pos-purchase-success'), scrollTo('pos-purchase-success')],

  // Simulator
  'simulador-motor-local.abrir': open('/store/simulator', 'simulator-client-select'),
  'simulador-motor-local.cliente': [
    waitFor('simulator-client-select'),
    select(
      'simulator-client-select',
      fieldValue('simulador-motor-local', 'cliente', 'Cliente'),
      'Cliente',
    ),
  ],
  'simulador-motor-local.tasa': simulatorRate(),
  'simulador-motor-local.monto': [
    waitFor('simulator-amount-input'),
    fill('simulator-amount-input', fieldValue('simulador-motor-local', 'monto', 'Monto'), 'Monto'),
  ],
  'simulador-motor-local.cuotas': [
    waitFor('simulator-installments-select'),
    select(
      'simulator-installments-select',
      fieldValue('simulador-motor-local', 'cuotas', 'Cuotas'),
      'Cuotas',
    ),
  ],
  'simulador-motor-local.gracia': [
    waitFor('simulator-grace-toggle'),
    check(
      'simulator-grace-toggle',
      fieldValue('simulador-motor-local', 'gracia', 'Aplicar dias de gracia del ciclo') === 'Sí',
      'Aplicar dias de gracia del ciclo',
    ),
  ],
  'simulador-motor-local.cronograma': [
    waitFor('simulator-schedule-list'),
    scrollTo('simulator-schedule-list'),
  ],

  // Offline sale (the presenter turns the network off in DevTools after opening POS)
  'modo-sin-conexion.abrir': open('/store/pos', 'pos-client-select'),
  'modo-sin-conexion.cliente': posClient('modo-sin-conexion', 'cliente'),
  'modo-sin-conexion.producto': posProduct('modo-sin-conexion'),
  'modo-sin-conexion.modalidad': [
    waitFor('pos-modality-single'),
    click('pos-modality-single', 'Modalidad de pago'),
  ],
  'modo-sin-conexion.pendiente': [
    waitFor('offline-queue-badge'),
    scrollTo('offline-queue-badge'),
  ],
  'modo-sin-conexion.sincronizada': [
    waitFor('pos-offline-synced-banner'),
    scrollTo('pos-offline-synced-banner'),
  ],

  // Cutoff lists
  'listas-al-corte.abrir': open('/store/cutoffs', 'cutoffs-cycle-select'),
  'listas-al-corte.ciclo-luis': cutoffCycle('ciclo-luis'),
  'listas-al-corte.luis': cutoffDetail('CLI-005'),
  'listas-al-corte.ciclo-maria': cutoffCycle('ciclo-maria'),
  'listas-al-corte.maria': cutoffDetail('CLI-001'),

  // Account statement
  'estado-de-cuenta.abrir': open('/store/accounts', 'account-client-select'),
  'estado-de-cuenta.maria': [
    waitFor('account-client-select'),
    select(
      'account-client-select',
      fieldValue('estado-de-cuenta', 'maria', 'Cliente consultado'),
      'Cliente consultado',
    ),
    waitFor('account-total-due'),
  ],

  // Collections
  'cobranza-detalle.abrir': open('/store/collections', 'collections-search-input'),
  'cobranza-detalle.maria': collectionsClient(
    '72819043',
    fieldValue('cobranza-detalle', 'maria', 'Cliente a cobrar'),
    'collections-imputation-card',
  ),
  'cobranza-detalle.imputacion': [
    waitFor('collections-imputation-card'),
    scrollTo('collections-imputation-card'),
  ],
  'cobranza-detalle.puntual': collectionsDate('puntual'),
  'cobranza-detalle.total-puntual': [waitFor('collections-total-due'), scrollTo('collections-total-due')],
  'cobranza-detalle.tarde': collectionsDate('tarde'),
  'cobranza-detalle.total-tarde': [waitFor('collections-total-due'), scrollTo('collections-total-due')],
  'cobranza-detalle.hoy': collectionsDate('hoy'),
  'cobranza-detalle.total-hoy': [waitFor('collections-total-due'), scrollTo('collections-total-due')],

  'cobro-maria.medio': [
    waitFor('collections-method-YAPE_PLIN'),
    click('collections-method-YAPE_PLIN', 'Medio de pago'),
  ],
  'cobro-maria.operacion': [
    waitFor('collections-operation-input'),
    fill(
      'collections-operation-input',
      fieldValue('cobro-maria', 'operacion', 'N.º de operación'),
      'N.º de operación',
    ),
  ],
  'cobro-maria.comprobante': [waitFor('collections-receipt-card'), scrollTo('collections-receipt-card')],

  'jorge-tasas-pactadas.total': collectionsClient(
    '10928374',
    fieldValue('jorge-tasas-pactadas', 'total', 'Cliente a cobrar'),
    'collections-imputation-card',
  ),
  'jorge-tasas-pactadas.editar': open(
    '/store/clients/33333333-3333-4333-8333-000000000003/edit',
    'client-comp-value-input',
  ),
  'jorge-tasas-pactadas.compensatoria': [
    waitFor('client-comp-value-input'),
    fill(
      'client-comp-value-input',
      fieldValue('jorge-tasas-pactadas', 'compensatoria', 'Tasa compensatoria'),
      'Tasa compensatoria',
      true,
    ),
  ],
  'jorge-tasas-pactadas.moratoria': [
    waitFor('client-mora-value-input'),
    fill(
      'client-mora-value-input',
      fieldValue('jorge-tasas-pactadas', 'moratoria', 'Tasa moratoria'),
      'Tasa moratoria',
      true,
    ),
  ],
  'jorge-tasas-pactadas.confirmacion': [
    waitFor('client-updated-banner'),
    scrollTo('client-updated-banner'),
  ],
  'jorge-tasas-pactadas.volver': open('/store/collections', 'collections-search-input'),
  'jorge-tasas-pactadas.jorge': collectionsClient(
    '10928374',
    fieldValue('jorge-tasas-pactadas', 'jorge', 'Cliente a cobrar'),
    'collections-imputation-card',
  ),

  // Early settlement
  'pago-anticipado.abrir-venta': open('/store/pos', 'pos-client-select'),
  'pago-anticipado.cliente': posClient('pago-anticipado', 'cliente'),
  'pago-anticipado.producto': posProduct('pago-anticipado'),
  'pago-anticipado.modalidad': [
    waitFor('pos-modality-single'),
    click('pos-modality-single', 'Modalidad de pago'),
  ],
  'pago-anticipado.compra-carlos': [waitFor('pos-purchase-success'), scrollTo('pos-purchase-success')],
  'pago-anticipado.abrir-cobrar': open('/store/collections', 'collections-search-input'),
  'pago-anticipado.cobrar-carlos': [
    ...collectionsClient(
      '41526374',
      fieldValue('pago-anticipado', 'cobrar-carlos', 'Cliente a cobrar'),
      'collections-early-zero-days-badge',
    ),
    scrollTo('collections-early-settlement-section'),
  ],
  'pago-anticipado.efectivo': [
    waitFor('collections-early-method-EFECTIVO'),
    click('collections-early-method-EFECTIVO', 'Medio de pago'),
  ],
  'pago-anticipado.liquidado': [waitFor('collections-receipt-card'), scrollTo('collections-receipt-card')],
  'pago-anticipado.elena': [
    ...collectionsClient(
      '46829105',
      fieldValue('pago-anticipado', 'elena', 'Cliente a cobrar'),
      'collections-early-settlement-section',
    ),
    scrollTo('collections-early-settlement-section'),
  ],

  // Store affiliation (signed-out tab)
  'afiliacion-tienda.abrir': open('/afiliar-tienda', 'affiliation-ruc-input'),
  'afiliacion-tienda.empresa': [
    waitFor('affiliation-ruc-input'),
    fill('affiliation-ruc-input', fieldValue('afiliacion-tienda', 'empresa', 'RUC'), 'RUC'),
    select('affiliation-category-select', fieldValue('afiliacion-tienda', 'empresa', 'Rubro o giro'), 'Rubro o giro'),
    fill(
      'affiliation-legal-name-input',
      fieldValue('afiliacion-tienda', 'empresa', 'Razón social'),
      'Razón social',
    ),
    fill(
      'affiliation-commercial-name-input',
      fieldValue('afiliacion-tienda', 'empresa', 'Nombre comercial'),
      'Nombre comercial',
    ),
  ],
  'afiliacion-tienda.direccion': [
    waitFor('affiliation-address-input'),
    fill(
      'affiliation-address-input',
      fieldValue('afiliacion-tienda', 'direccion', 'Dirección del local'),
      'Dirección del local',
    ),
  ],
  'afiliacion-tienda.titular': [
    waitFor('affiliation-owner-name-input'),
    fill(
      'affiliation-owner-name-input',
      fieldValue('afiliacion-tienda', 'titular', 'Nombre completo del titular'),
      'Nombre completo del titular',
    ),
    fill('affiliation-owner-dni-input', fieldValue('afiliacion-tienda', 'titular', 'DNI del titular'), 'DNI del titular'),
  ],
  'afiliacion-tienda.contacto': [
    waitFor('affiliation-phone-input'),
    fill('affiliation-phone-input', fieldValue('afiliacion-tienda', 'contacto', 'Celular de contacto'), 'Celular de contacto'),
    fill(
      'affiliation-owner-email-input',
      fieldValue('afiliacion-tienda', 'contacto', 'Correo del administrador'),
      'Correo del administrador',
    ),
  ],
  'afiliacion-tienda.codigo': [
    waitFor('affiliation-fill-demo-otp-btn'),
    click('affiliation-fill-demo-otp-btn'),
  ],
  'afiliacion-tienda.seguimiento': [waitFor('affiliation-verified-banner')],

  // Platform admin
  'admin-sistema.tiendas': [
    waitFor('admin-affiliations-section'),
    scrollTo('admin-affiliations-section'),
  ],
  'admin-sistema.topes': open('/admin/rate-caps', 'rate-caps-list'),
  'admin-sistema.usuarios': open('/admin/users', 'users-list'),
  'admin-sistema.auditoria': open('/admin/audit', 'audit-filter-btn'),
  'admin-sistema.bitacora': [waitFor('audit-list'), scrollTo('audit-list')],
};
