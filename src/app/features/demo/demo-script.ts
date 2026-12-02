import { DemoLogin, DemoStep } from './demo-script.model';

const TIENDA: DemoLogin = { profile: 'Tienda', user: 'admin@donjose.pe', password: 'TiendaDonJose2026!' };
const MARIA: DemoLogin = { profile: 'Cliente', user: 'maria.mendoza', password: 'ClienteMaria2026!' };
const ADMIN: DemoLogin = { profile: 'Admin.', user: 'admin@credi.pe', password: 'AdminCredi2026!' };

/** Live cut-off of CLI-005 (Luis), generated during the demo. Figures come from the backend engine. */
const LUIS = {
  capital: '127.10',
  interes: '1.04',
  total: '128.14',
};

/**
 * Presenter script for the strict 10-minute live defense (12 valid-data-first atomic steps)
 * plus preparation and 4 extra Q&A steps (`extraOnly: true`). Figures match system date 03/12/2026.
 */
export const DEMO_SCRIPT: readonly DemoStep[] = [
  {
    id: 'preparacion',
    section: 'Antes de empezar',
    title: 'Dejar todo listo (no se comparte)',
    window: 'preparacion',
    say:
      '• Preparo esta consola en la segunda pantalla antes de compartir.\n'
      + '• Verifico la fecha 03/12/2026 y reinicio la base para partir con los saldos exactos.',
    actions: [
      {
        id: 'clave',
        do: 'Pulsa "Clave demo" y pega la clave (solo la primera vez en esta PC).',
        say:
          '• Habilito los controles de reinicio y puntos de restauración.\n'
          + '• La clave queda guardada solo en este navegador.',
        show: [],
      },
      {
        id: 'servidor',
        do: 'Confirma "Servidor listo" y la fecha 03/12/2026 (si duerme, pulsa "Despertar servidor").',
        say:
          '• Verifico que el servidor esté despierto antes de empezar.\n'
          + '• La fecha de Lima 03/12/2026 fija cortes, vencimientos e intereses.',
        show: ['Servidor listo · 03/12/2026'],
      },
      {
        id: 'reiniciar',
        do: 'Pulsa "Reiniciar demo" y confirma para cargar el estado inicial de la expo.',
        say:
          '• Restauro los datos semilla de Bodega Don José.\n'
          + '• Partimos sin cobros ni ventas duplicadas.',
        show: [],
      },
      {
        id: 'ventanas',
        do: 'Ventana 1 (compartida): pestaña 1 "Tienda" y pestaña 2 "María" en /login. Ventana 2: esta consola /demo.',
        say:
          '• Dejo "Recordar sesión" desmarcado para aislar Tienda y María en sus pestañas.\n'
          + '• La consola queda en el segundo monitor, fuera de la pantalla compartida.',
        show: [],
      },
      {
        id: 'compartir',
        do: 'Comparte solo la Ventana 1 con la pestaña "Tienda" activa y zoom al 110 %.',
        say:
          '• Dejo la pestaña de la bodega al frente con buen tamaño de letra.\n'
          + '• Todo listo para arrancar el cronómetro de 10 minutos.',
        show: [],
      },
    ],
    show: ['Servidor listo · 03/12/2026 · 2 pestañas en Ventana 1'],
    minutes: 2,
  },
  {
    id: 'paso-01',
    section: 'Inicio · Acceso',
    title: 'Entrar como Bodega Don José',
    window: 'tienda',
    route: '/login',
    login: TIENDA,
    targetTimeRange: '00:00 - 00:35',
    guideImage: '/assets/demo/steps/paso-01.png',
    guideCaption: 'Recuadro rojo: perfil Tienda, usuario, clave y botón Iniciar sesión.',
    say:
      '• Buenos días, vamos a recorrer el ciclo completo del crédito en Credi con datos válidos.\n'
      + '• Tomamos hoy 3 de diciembre como fecha operativa de Bodega Don José.',
    actions: [
      {
        id: 'abrir',
        do: 'En la pestaña "Tienda" (/login), señala los 3 perfiles: Tienda, Cliente y Admin.',
        say:
          '• El acceso unificado separa los tres roles de la plataforma.\n'
          + '• Empezamos entrando como administrador de la bodega.',
        show: ['Perfiles: Tienda · Cliente · Admin.'],
      },
      {
        id: 'credenciales',
        do: 'Elige "Tienda", copia o escribe el correo y la clave (sin "Recordar sesión") y pulsa "Iniciar sesión".',
        fields: [
          { label: 'Perfil', value: 'Tienda' },
          { label: 'Usuario o correo', value: TIENDA.user },
          { label: 'Contraseña', value: TIENDA.password },
        ],
        press: 'Iniciar sesión',
        say:
          '• Ingresamos como Bodega Don José para gestionar clientes, ventas y cobranzas.\n'
          + '• Entramos directo a la cartera de clientes.',
        show: [],
      },
    ],
    show: ['Bodega Don José · Fecha operativa 03/12/2026'],
    ifAsked: [
      {
        q: '¿Qué fecha usa el sistema?',
        a: 'La fecha real de Lima en el servidor, fijada al 03/12/2026 para alinear cortes, vencimientos e intereses.',
      },
    ],
    covers: ['Acceso por roles'],
    minutes: 0.6,
  },
  {
    id: 'paso-02',
    section: 'Tienda · Cartera',
    title: 'Cartera y Exigible hoy',
    window: 'tienda',
    route: '/store/clients',
    targetTimeRange: '00:35 - 01:20',
    guideImage: '/assets/demo/steps/paso-02.png',
    guideCaption: 'Recuadro rojo: Exigible hoy de María (S/ 143.19, atraso 5 d) y Bloqueado de Jorge (S/ 313.74).',
    say:
      '• La pantalla principal muestra de inmediato a quién cobrar hoy.\n'
      + '• Cada tarjeta separa lo exigible hoy de las cuotas futuras.',
    actions: [
      {
        id: 'abrir',
        do: 'En "Clientes" (/store/clients), señala las tarjetas de María, Jorge, Elena y Luis.',
        say:
          '• María tiene S/ 143.19 exigibles hoy con 5 días de atraso desde el 28 de noviembre.\n'
          + '• Jorge lleva más de 30 días de atraso y está bloqueado con S/ 313.74.\n'
          + '• Elena y Luis aparecen al día con S/ 0.00 exigible.',
        show: [
          'María (CLI-001): Exigible hoy S/ 143.19 · Con atraso 5 d',
          'Jorge (CLI-003): S/ 313.74 · Bloqueado',
          'Elena y Luis: S/ 0.00 · Al día',
        ],
      },
      {
        id: 'con-atraso',
        do: 'Toca el chip "Con atraso" para aislar morosos y vuelve a "Todos".',
        say:
          '• Los filtros permiten priorizar la cobranza diaria en un toque.\n'
          + '• Volvemos a la lista completa para inspeccionar las tasas pactadas.',
        show: ['Filtro Con atraso -> María S/ 143.19'],
      },
    ],
    show: [
      'María: S/ 143.19 exigible (5 d atraso)',
      'Jorge: S/ 313.74 bloqueado',
      'Elena y Luis: S/ 0.00 al día',
    ],
    ifAsked: [
      {
        q: '¿Por qué María debe S/ 143.19 si su deuda total es mayor?',
        a: 'Su deuda total es S/ 425.17, pero hoy solo venció su lista del 28/11 (S/ 143.19); el resto vence el 28/12 y meses siguientes.',
      },
    ],
    covers: ['Prueba 8', 'Verificación f'],
    minutes: 0.75,
  },
  {
    id: 'paso-03',
    section: 'Tienda · Condiciones',
    title: 'Tasa nominal de Elena y tope BCRP',
    window: 'tienda',
    route: '/store/clients/33333333-3333-4333-8333-000000000004/edit',
    targetTimeRange: '01:20 - 02:05',
    guideImage: '/assets/demo/steps/paso-03.png',
    guideCaption: 'Recuadro rojo: TNA 24 % cap. diaria -> TEA 27.1147 % (27.1147500 %), TEM 2.0194542 % y sello tope BCRP.',
    say:
      '• Cada cliente pacta su línea, ciclo y tasas bajo consentimiento Ley 27291.\n'
      + '• Veamos cómo se convierte la tasa nominal diaria de Elena y se valida el tope BCRP.',
    actions: [
      {
        id: 'abrir',
        do: 'Pulsa "Editar" en la tarjeta de Elena (CLI-004).',
        say:
          '• Abrimos la ficha crediticia de Elena Vargas.\n'
          + '• Sus condiciones respaldan tanto compras en cuotas como pagos únicos.',
        show: [],
      },
      {
        id: 'tasas',
        do: 'Baja a "Tasas pactadas" y señala TNA 24 % cap. diaria -> TEA 27.1147 % y tope BCRP.',
        say:
          '• Elena pactó una TNA de 24 % con capitalización diaria.\n'
          + '• En año comercial 360/30 equivale a una TEA de 27.1147500 % y TEM de 2.0194542 %.\n'
          + '• El indicador confirma que cumple el tope BCRP vigente de 114.68 %.',
        show: [
          'TNA 24 % cap. diaria -> TEA 27.1147500 %',
          'TEM equivalente (360/30): 2.0194542 %',
          'Dentro del tope BCRP vigente (114.68 %)',
        ],
      },
    ],
    show: ['TNA 24 % diaria -> TEA 27.1147 %', 'TEM 2.0194542 %', 'Tope BCRP 114.68 % OK'],
    ifAsked: [
      {
        q: '¿Cómo se convierte TNA a TEA y TEM?',
        a: 'TEA = (1 + TNA/360)^360 - 1 = 27.1147500 %, y TEM = (1 + TEA)^(30/360) - 1 = 2.0194542 %.',
      },
    ],
    covers: ['Prueba 3'],
    minutes: 0.75,
  },
  {
    id: 'paso-04',
    section: 'Tienda · Catálogo',
    title: 'Catálogo con doble precio y fotos',
    window: 'tienda',
    route: '/store/catalog',
    targetTimeRange: '02:05 - 02:45',
    guideImage: '/assets/demo/steps/paso-04.png',
    guideCaption: 'Recuadro rojo: foto real del producto, precio contado vs. crédito y códigos ELE-001/002/003 y CAN-001.',
    say:
      '• En el catálogo cada producto separa su precio al contado del precio a crédito.\n'
      + '• El precio a crédito es siempre el capital base cuando vendemos fiado.',
    actions: [
      {
        id: 'abrir',
        do: 'Abre "Catálogo" (/store/catalog) y señala las tarjetas con fotos reales y doble precio.',
        say:
          '• Vemos los productos de la bodega incluyendo electrodomésticos ELE-001, ELE-002 y ELE-003.\n'
          + '• El frigobar ELE-003 cuesta S/ 510.00 al contado y S/ 540.00 a crédito.',
        show: ['ELE-001 S/ 240 · ELE-002 S/ 420 · ELE-003 S/ 540 crédito'],
      },
      {
        id: 'can-001',
        do: 'Filtra "CAN-001" para mostrar la Canasta Familiar Premium (S/ 180.00 crédito).',
        fields: [{ label: 'Buscar', value: 'CAN-001' }],
        say:
          '• Ubicamos la canasta CAN-001 con S/ 170.00 al contado y S/ 180.00 a crédito.\n'
          + '• Esos S/ 180.00 serán el capital de la venta en cuotas de Elena.',
        show: ['CAN-001: Contado S/ 170.00 · Crédito S/ 180.00'],
      },
    ],
    show: ['ELE-001/002/003: doble precio visible', 'CAN-001: S/ 180.00 a crédito'],
    covers: ['Prueba 2'],
    minutes: 0.65,
  },
  {
    id: 'paso-05',
    section: 'Tienda · Vender',
    title: 'Venta en 3 cuotas con gracia total',
    window: 'tienda',
    route: '/store/pos',
    targetTimeRange: '02:45 - 04:00',
    guideImage: '/assets/demo/steps/paso-05.png',
    guideCaption: "Recuadro rojo: gracia 25 d (P' S/ 183.02), 3 cuotas de S/ 63.49, TCEA 26.7691901 % y Registrar compra.",
    say:
      '• Pasamos al punto de venta para registrar una compra válida en 3 cuotas con gracia total.\n'
      + '• Todo el cálculo usa año comercial 360/30 y redondeo HALF_UP.',
    actions: [
      {
        id: 'abrir',
        do: 'Abre "Vender" (/store/pos).',
        say:
          '• Estamos en el punto de venta de la bodega.\n'
          + '• Seleccionaremos a Elena y armaremos su compra en cuotas.',
        show: [],
      },
      {
        id: 'cliente',
        do: 'Selecciona a Elena Vargas en "Cliente".',
        fields: [{ label: 'Cliente', value: 'Elena Vargas' }],
        say:
          '• Al elegir a Elena se carga su línea disponible y su ciclo de corte 17 / pago 28.\n'
          + '• Sus tasas pactadas se aplican automáticamente a la venta.',
        show: [],
      },
      {
        id: 'producto',
        do: 'Busca "CAN-001", agrégala al carrito, elige "En cuotas", "3" cuotas y deja gracia "Sí".',
        fields: [
          { label: 'Buscar producto', value: 'CAN-001' },
          { label: 'Modalidad de pago', value: 'En cuotas' },
          { label: 'Numero de cuotas', value: '3' },
          { label: 'Aplicar periodo de gracia hasta pago del ciclo', value: 'Sí' },
        ],
        say:
          '• Agregamos CAN-001 por S/ 180.00 en 3 cuotas con gracia hasta el pago del ciclo.\n'
          + '• Como hoy es 3 de diciembre y el ciclo paga el 28, corren 25 días de gracia.',
        show: ['Capital S/ 180.00 · 3 cuotas · Gracia 25 días'],
      },
      {
        id: 'auditoria',
        do: 'Baja a "Auditoría financiera (Método francés)" y abre el cronograma de cuotas.',
        say:
          '• Los 25 días de gracia capitalizan el saldo a S/ 183.02.\n'
          + '• El método francés arroja 3 cuotas iguales de S/ 63.49 cerrando el saldo en cero.\n'
          + '• La TCEA del cronograma fechado resulta 26.7691901 %.',
        show: [
          "Fin de gracia 28/12 (25 d) -> P' = S/ 183.02",
          '3 cuotas de S/ 63.49 · Saldo final 0.00',
          'TCEA (sin comisiones) 26.7691901 %',
        ],
      },
      {
        id: 'registrar',
        do: 'Pulsa "Registrar compra a credito" y muestra el ticket REC-9106.',
        press: 'Registrar compra a credito',
        say:
          '• Confirmamos la compra y el sistema emite el comprobante REC-9106.\n'
          + '• Sus 3 cuotas quedan programadas para enero, febrero y marzo.',
        show: ['Compra registrada · Ticket REC-9106'],
      },
    ],
    show: ["P' = S/ 183.02", '3 × S/ 63.49', 'TCEA 26.7691901 %', 'REC-9106'],
    ifAsked: [
      {
        q: '¿Por qué la TCEA es 26.7691901 % y no 27.1147500 %?',
        a: 'Porque la TCEA es la TIR real de los flujos en sus fechas exactas en base 360 (incluyendo la gracia inicial de 25 días).',
      },
    ],
    covers: ['Prueba 5', 'Verificación b'],
    mutates: true,
    minutes: 1.25,
  },
  {
    id: 'paso-06',
    section: 'Tienda · Listas al corte',
    title: 'Listas al corte en vivo',
    window: 'tienda',
    route: '/store/cutoffs',
    targetTimeRange: '04:00 - 04:50',
    guideImage: '/assets/demo/steps/paso-06.png',
    guideCaption: 'Recuadro rojo: corte 02/12 generado (Luis S/ 128.14) y corte 17/11 de María (S/ 142.78 -> S/ 143.19).',
    say:
      '• El corte cierra las compras del ciclo y agrupa lo que vence en la fecha de pago.\n'
      + '• Generaremos en vivo el corte de ayer de Luis y revisaremos el corte previo de María.',
    actions: [
      {
        id: 'abrir',
        do: 'Abre "Listas al corte" (/store/cutoffs).',
        say:
          '• Desde aquí la tienda genera las listas de cada ciclo cerrado.\n'
          + '• Empezamos con el ciclo del 2 de diciembre.',
        show: [],
      },
      {
        id: 'ciclo-luis',
        do: 'Elige el corte "02/12/2026", pulsa "Actualizar corte del 02/12/2026" y abre a Luis (CLI-005).',
        fields: [{ label: 'Corte', value: '02/12/2026' }],
        press: 'Actualizar corte del 02/12/2026',
        say:
          `• El sistema agrupa las dos compras de Luis con interés compensatorio hasta su pago el 12 de diciembre.\n`
          + `• Vemos S/ ${LUIS.capital} de capital y S/ ${LUIS.interes} de interés para un total de S/ ${LUIS.total}.`,
        show: [`Luis (CLI-005): S/ ${LUIS.capital} + S/ ${LUIS.interes} = S/ ${LUIS.total} al 12/12`],
      },
      {
        id: 'ciclo-maria',
        do: 'Cambia al corte "17/11/2026" y abre la fila de María (CLI-001).',
        fields: [{ label: 'Corte', value: '17/11/2026' }],
        say:
          '• En el corte del 17 de noviembre la lista de María se emitió por S/ 142.78 al 28 de noviembre.\n'
          + '• Como han pasado 5 días desde el vencimiento, hoy su total actualizado sube a S/ 143.19.',
        show: ['María (17/11): emitida S/ 142.78 -> hoy S/ 143.19 (5 d atraso)'],
      },
    ],
    show: [`Luis (02/12): S/ ${LUIS.total}`, 'María (17/11): S/ 142.78 -> S/ 143.19 hoy'],
    covers: ['Prueba 8'],
    mutates: true,
    minutes: 0.85,
  },
  {
    id: 'paso-07',
    section: 'Tienda · Cuentas',
    title: 'Estado de cuenta de María',
    window: 'tienda',
    route: '/store/accounts',
    targetTimeRange: '04:50 - 05:40',
    guideImage: '/assets/demo/steps/paso-07.png',
    guideCaption: 'Recuadro rojo: Exigible hoy S/ 143.19, Por vencer 28/12 S/ 128.61, desglose y botones PDF / WhatsApp.',
    say:
      '• En Cuentas el bodeguero ve el estado completo del cliente en una sola vista.\n'
      + '• Consultemos a María antes de mostrarle su propio portal.',
    actions: [
      {
        id: 'abrir',
        do: 'Abre "Cuentas" (/store/accounts).',
        say:
          '• Abrimos la pantalla de estados de cuenta.\n'
          + '• Aquí consultaremos la situación completa de María.',
        show: [],
      },
      {
        id: 'maria',
        do: 'Selecciona a María Mendoza y señala Exigible hoy S/ 143.19, Por vencer S/ 128.61 y botones PDF / WhatsApp.',
        fields: [{ label: 'Cliente consultado', value: 'María Mendoza' }],
        say:
          '• Vemos S/ 143.19 exigibles hoy y S/ 128.61 proyectados para el 28 de diciembre.\n'
          + '• El desglose muestra mora S/ 0.07, compensatorio S/ 5.09 y capital S/ 138.03.\n'
          + '• También están listos los botones para exportar el PDF o compartir por WhatsApp.',
        show: [
          'TOTAL A PAGAR HOY: S/ 143.19',
          'Por vencer 28/12/2026: S/ 128.61',
          'Desglose: Mora 0.07 · Comp. 5.09 · Capital 138.03',
          'Botones PDF y WhatsApp listos',
        ],
      },
    ],
    show: ['Exigible hoy: S/ 143.19', 'Por vencer 28/12: S/ 128.61', 'PDF y WhatsApp'],
    covers: ['Prueba 8', 'Verificación e'],
    minutes: 0.85,
  },
  {
    id: 'paso-08',
    section: 'Cliente · Portal',
    title: 'Portal de María (espejo cliente)',
    window: 'cliente',
    route: '/login',
    login: MARIA,
    targetTimeRange: '05:40 - 06:20',
    guideImage: '/assets/demo/steps/paso-08.png',
    guideCaption: 'Recuadro rojo: /client/account mostrando exactamente S/ 143.19 hoy y S/ 128.61 al 28/12.',
    say:
      '• Pasamos a la segunda pestaña donde María consulta su cuenta desde su propio acceso.\n'
      + '• Veremos la misma cifra al céntimo para dar transparencia total al cliente.',
    actions: [
      {
        id: 'pestana',
        do: 'Cambia a la pestaña "María" (/login).',
        say:
          '• Abrimos la pestaña dedicada del cliente sin cerrar la sesión de la tienda.\n'
          + '• Entraremos con el usuario de María.',
        show: [],
      },
      {
        id: 'credenciales',
        do: 'Elige perfil "Cliente", ingresa maria.mendoza / ClienteMaria2026! y pulsa "Iniciar sesión".',
        fields: [
          { label: 'Perfil', value: 'Cliente' },
          { label: 'Usuario o correo', value: MARIA.user },
          { label: 'Contraseña', value: MARIA.password },
        ],
        press: 'Iniciar sesión',
        say:
          '• Ingresamos al portal de cliente en /client/account.\n'
          + '• Comparamos de inmediato los saldos con lo que vio la tienda.',
        show: [],
      },
      {
        id: 'resumen',
        do: 'Señala "Debes pagar hoy S/ 143.19" y "Por vencer S/ 128.61 · 28/12/2026".',
        say:
          '• El portal muestra los mismos S/ 143.19 por pagar hoy y S/ 128.61 para el 28 de diciembre.\n'
          + '• Su crédito disponible es S/ 74.83 de una línea de S/ 500.00.',
        show: [
          'Debes pagar hoy: S/ 143.19',
          'Por vencer 28/12/2026: S/ 128.61',
          'Disponible: S/ 74.83 / 500.00',
        ],
      },
    ],
    show: ['Portal María = Tienda: S/ 143.19 hoy · S/ 128.61 el 28/12'],
    covers: ['Prueba 9', 'Verificación e'],
    minutes: 0.65,
  },
  {
    id: 'paso-09',
    section: 'Tienda · Cobrar',
    title: 'Cobrar a María por Yape (Art. 1257)',
    window: 'tienda',
    route: '/store/collections',
    targetTimeRange: '06:20 - 07:30',
    guideImage: '/assets/demo/steps/paso-09.png',
    guideCaption: 'Recuadro rojo: Yape/Plin, OP-778219, barras de imputación Mora 0.07 -> Comp 5.09 -> Capital 138.03.',
    voucherImage: '/assets/demo/vouchers/yape-maria-143-19.png',
    voucherLabel: 'Voucher Yape · S/ 143.19 · OP-778219',
    say:
      '• Volvemos a la tienda para cobrar la deuda vencida de María con su voucher Yape.\n'
      + '• Veremos la imputación legal de pagos y la liberación inmediata de su línea.',
    actions: [
      {
        id: 'abrir',
        do: 'Vuelve a la pestaña "Tienda" y abre "Cobrar" (/store/collections).',
        say:
          '• Abrimos el módulo de cobranza en la pestaña de la bodega.\n'
          + '• Buscamos a María por su DNI para cargar su lista vencida.',
        show: [],
      },
      {
        id: 'maria',
        do: 'Busca y selecciona a María Mendoza (DNI 72819043).',
        fields: [{ label: 'Cliente a cobrar', value: 'María Mendoza' }],
        say:
          '• Se carga el total exigible de S/ 143.19.\n'
          + '• La tarjeta de imputación desglosa Mora S/ 0.07, Compensatorio S/ 5.09 y Capital S/ 138.03.',
        show: ['Mora S/ 0.07 -> Comp. S/ 5.09 -> Capital S/ 138.03 = S/ 143.19'],
      },
      {
        id: 'yape',
        do: 'Abre "Ver voucher Yape/Plin preparado", elige "Yape / Plin", ingresa OP-778219 y cobra.',
        fields: [
          { label: 'Medio de pago', value: 'Yape / Plin' },
          { label: 'N.º de operación', value: 'OP-778219' },
        ],
        press: 'Registrar cobro y emitir comprobante',
        say:
          '• Verificamos el voucher Yape por S/ 143.19 con operación OP-778219.\n'
          + '• Registramos el cobro íntegro y el disponible de María sube a S/ 218.02.',
        show: ['Comprobante emitido · OP-778219 · Disponible S/ 218.02'],
      },
      {
        id: 'portal',
        window: 'cliente',
        do: 'Cambia a la pestaña "María" y recarga (F5) para confirmar S/ 0.00 exigible hoy.',
        say:
          '• Al recargar su portal, María ve S/ 0.00 por pagar hoy.\n'
          + '• Solo queda programado su vencimiento futuro del 28 de diciembre por S/ 128.61.',
        show: ['Portal María actualizado: S/ 0.00 hoy · S/ 128.61 al 28/12'],
      },
    ],
    show: [
      'Imputación: Mora 0.07 -> Comp. 5.09 -> Capital 138.03',
      'Yape OP-778219 · S/ 143.19',
      'Portal María: S/ 0.00 hoy',
    ],
    ifAsked: [
      {
        q: '¿Por qué no se permite cobrar un abono parcial?',
        a: 'Por el principio de pago íntegro del Código Civil, se cobra el total exigible de la lista vencida.',
      },
    ],
    covers: ['Prueba 6a', 'Prueba 8'],
    mutates: true,
    minutes: 1.15,
  },
  {
    id: 'paso-10',
    section: 'Tienda · Cobrar',
    title: 'Pago anticipado de Elena (Plin)',
    window: 'tienda',
    route: '/store/collections',
    targetTimeRange: '07:30 - 08:30',
    guideImage: '/assets/demo/steps/paso-10.png',
    guideCaption: 'Recuadro rojo: tarjeta Liquidación anticipada REC-9105 a 9 días (S/ 241.44, ahorro S/ 4.06) y Plin OP-884310.',
    voucherImage: '/assets/demo/vouchers/plin-elena-241-44.png',
    voucherLabel: 'Voucher Plin · S/ 241.44 · OP-884310',
    say:
      '• Si un cliente prepaga antes de su fecha de pago, solo paga el interés de los días usados.\n'
      + '• Veamos el prepago de la licuadora REC-9105 de Elena con su voucher Plin.',
    actions: [
      {
        id: 'elena',
        do: 'Vuelve a "Tienda" ("Siguiente cobranza") y selecciona a Elena Vargas (DNI 46829105).',
        fields: [{ label: 'Cliente a cobrar', value: 'Elena Vargas' }],
        say:
          '• Elena tiene la compra REC-9105 que normalmente vencería el 28 de diciembre.\n'
          + '• Como solo pasaron 9 días desde la compra, liquidarla hoy cuesta S/ 241.44 con un ahorro de S/ 4.06.',
        show: ['REC-9105 a 9 días: S/ 241.44 · Ahorro S/ 4.06 frente al 28/12'],
      },
      {
        id: 'liquidar',
        do: 'Pulsa "Liquidar anticipadamente", abre el voucher Plin, elige "Yape / Plin", ingresa OP-884310 y confirma.',
        fields: [
          { label: 'Medio de pago', value: 'Yape / Plin' },
          { label: 'N.º de operación', value: 'OP-884310' },
        ],
        press: 'Confirmar liquidación',
        say:
          '• Verificamos el voucher Plin por S/ 241.44 con operación OP-884310.\n'
          + '• Confirmamos la liquidación anticipada y el ahorro queda registrado en el comprobante.',
        show: ['Liquidación confirmada · S/ 241.44 · OP-884310'],
      },
    ],
    show: ['REC-9105 (9 días): S/ 241.44', 'Ahorro: S/ 4.06', 'Plin OP-884310'],
    covers: ['Prueba 7'],
    mutates: true,
    minutes: 1.0,
  },
  {
    id: 'paso-11',
    section: 'Tienda · Simulador',
    title: 'Simulador financiero exacto',
    window: 'tienda',
    route: '/store/simulator',
    targetTimeRange: '08:30 - 09:15',
    guideImage: '/assets/demo/steps/paso-11.png',
    guideCaption: 'Recuadro rojo: TNA 36 % anual, método francés, cronograma con cuotas iguales y resumen TEA / TEM / TCEA.',
    say:
      '• Antes de vender, la tienda puede proyectar cualquier cronograma en el Simulador.\n'
      + '• Probemos una tasa nominal anual del 36 % con capitalización diaria en modo libre.',
    actions: [
      {
        id: 'abrir',
        do: 'Abre "Simulador" (/store/simulator) con "Parámetros personalizados (simulación libre)".',
        say:
          '• Dejamos la simulación libre para ingresar parámetros sin afectar a ningún cliente.\n'
          + '• Así la tienda explica el plan de pagos antes de confirmar una compra.',
        show: [],
      },
      {
        id: 'calcular',
        do: 'Elige Nominal · Anual · 36, monto 500, 3 cuotas, sin gracia y pulsa "Calcular cronograma".',
        fields: [
          { label: 'Tipo tasa · Plazo tasa · Tasa (%)', value: 'Nominal · Anual · 36' },
          { label: 'Monto', value: '500' },
          { label: 'Cuotas', value: '3' },
          { label: 'Aplicar dias de gracia del ciclo', value: 'No' },
        ],
        press: 'Calcular cronograma',
        say:
          '• La TNA 36 % cap. diaria se convierte a TEA 43.3071610 % y su TEM equivalente.\n'
          + '• El método francés distribuye las 3 cuotas al céntimo con saldo final cero.\n'
          + '• El motor local y el servidor producen exactamente los mismos decimales.',
        show: ['TNA 36 % cap. diaria -> TEA 43.3071610 %', 'Método francés exacto al céntimo (360/30)'],
      },
    ],
    show: ['TNA 36 % diaria -> TEA 43.3071610 %', 'Método francés exacto al céntimo'],
    covers: ['Verificación c'],
    minutes: 0.75,
  },
  {
    id: 'paso-12',
    section: 'Admin · Plataforma y cierre',
    title: 'Topes BCRP, Auditoría y Cierre',
    window: 'admin',
    route: '/admin/rate-caps',
    login: ADMIN,
    targetTimeRange: '09:15 - 10:00',
    guideImage: '/assets/demo/steps/paso-12.png',
    guideCaption: 'Recuadro rojo: Topes BCRP 114.68 % / 17.20 %, menú Tiendas y bitácora inmutable en Auditoría.',
    say:
      '• Cerramos con el perfil Admin para mostrar el gobierno de topes BCRP y la trazabilidad.\n'
      + '• Todas las operaciones que ejecutamos hoy quedan auditadas.',
    actions: [
      {
        id: 'salir',
        do: 'Pulsa "Salir" en la pestaña Tienda para volver a /login.',
        say:
          '• Cerramos la sesión de la bodega para ingresar como administrador de Credi.\n'
          + '• Este rol gobierna las reglas de toda la plataforma.',
        show: [],
      },
      {
        id: 'login',
        do: 'Elige "Admin.", ingresa admin@credi.pe / AdminCredi2026! y pulsa "Iniciar sesión".',
        fields: [
          { label: 'Perfil', value: 'Admin.' },
          { label: 'Usuario o correo', value: ADMIN.user },
          { label: 'Contraseña', value: ADMIN.password },
        ],
        press: 'Iniciar sesión',
        say:
          '• Entramos al panel administrativo de la plataforma.\n'
          + '• Revisamos tiendas afiliadas, topes vigentes y auditoría.',
        show: [],
      },
      {
        id: 'topes',
        do: 'Abre "Topes BCRP" (/admin/rate-caps) y muestra 114.68 % / 17.20 %.',
        say:
          '• Aquí se publican los topes semestrales del BCRP: 114.68 % compensatorio y 17.20 % moratorio.\n'
          + '• Ninguna tienda afiliada puede pactar tasas por encima de estos límites.',
        show: ['Topes BCRP vigentes: 114.68 % comp. · 17.20 % mora'],
      },
      {
        id: 'auditoria',
        do: 'Muestra brevemente "Tiendas" y abre "Auditoría" (/admin/audit), pulsa "Consultar bitácora" y cierra.',
        press: 'Consultar bitácora',
        say:
          '• En Tiendas vemos las bodegas afiliadas y en Auditoría la bitácora inmutable de ventas, cobros y prepagos.\n'
          + '• Con esto completamos todo el flujo financiero en vivo en 10 minutos, muchas gracias.',
        show: ['Tiendas afiliadas + Bitácora inmutable de operaciones de hoy'],
      },
    ],
    show: ['Topes BCRP: 114.68 % / 17.20 %', 'Bitácora inmutable verificada', 'Cierre de defensa'],
    ifAsked: [
      {
        q: '¿Dónde está implementada la lógica financiera?',
        a: 'En credi-backend (FinancialEngine, CutoffOverdueCalculator y PaymentAllocationService) con BigDecimal 360/30 y paridad en el frontend.',
      },
    ],
    covers: ['Prueba 1', 'Prueba 10'],
    minutes: 0.75,
  },

  // ---------- Extra / Preguntas (fuera del reloj de 10 minutos) ----------

  {
    id: 'extra-validaciones-bcrp',
    section: 'Extra · Validaciones',
    title: 'Validaciones de identidad y topes BCRP',
    window: 'tienda',
    route: '/store/clients/new',
    extraOnly: true,
    optional: true,
    say:
      '• Si nos piden probar validaciones negativas, abrimos Nuevo cliente sin guardar.\n'
      + '• Verificamos DNI, CE, celular y el bloqueo de tasas por encima de los topes BCRP.',
    actions: [
      {
        id: 'abrir',
        do: 'Abre "Nuevo cliente" (/store/clients/new).',
        say:
          '• En el formulario de alta probamos primero la validación de documento.\n'
          + '• Luego probaremos tasas que exceden los límites legales.',
        show: [],
      },
      {
        id: 'dni',
        do: 'Ingresa un DNI incompleto (1234) y muestra el mensaje de 8 dígitos numéricos.',
        fields: [{ label: 'DNI / CE', value: '1234' }],
        say:
          '• El campo exige 8 dígitos exactos para DNI y formato válido para CE o celular.\n'
          + '• Así evitamos registros duplicados o inconsistentes.',
        show: ['DNI debe tener exactamente 8 dígitos numéricos'],
      },
      {
        id: 'tope-compensatorio',
        do: 'Ingresa tasa compensatoria Efectiva Anual 500 %.',
        fields: [{ label: 'Tasa compensatoria', value: 'Efectiva · Anual · 500' }],
        say:
          '• Al colocar 500 % anual, aparece la alerta de que supera el tope BCRP de 114.68 %.\n'
          + '• El sistema impide guardar condiciones usurarias.',
        show: ['Supera el tope BCRP vigente (114.68 %)'],
      },
      {
        id: 'tope-moratorio',
        do: 'Ingresa tasa moratoria Efectiva Anual 36 %.',
        fields: [{ label: 'Tasa moratoria', value: 'Efectiva · Anual · 36' }],
        say:
          '• Con 36 % de mora, supera el tope moratorio de 17.20 % (15 % del compensatorio).\n'
          + '• Salimos sin guardar para mantener limpia la cartera.',
        show: ['Mora (36.00 %) supera tope BCRP (17.20 %)'],
      },
    ],
    show: ['DNI 8 dígitos · Topes BCRP 114.68 % / 17.20 % bloquean excesos'],
    covers: ['Prueba 1', 'Prueba 3'],
    minutes: 1.5,
  },
  {
    id: 'extra-jorge-tasas',
    section: 'Extra · Integridad histórica',
    title: 'Editar tasas de Jorge mantiene su corte S/ 313.74',
    window: 'tienda',
    route: '/store/collections',
    extraOnly: true,
    optional: true,
    mutates: true,
    say:
      '• Una pregunta frecuente es qué pasa con deudas ya emitidas si cambiamos las tasas del cliente.\n'
      + '• Comprobaremos que el corte vencido de Jorge conserva sus tasas originales.',
    actions: [
      {
        id: 'abrir',
        do: 'Abre "Cobrar" (/store/collections).',
        say:
          '• Abrimos Cobrar para consultar el saldo vencido actual de Jorge.\n'
          + '• Ese monto será nuestra referencia antes de editar sus condiciones.',
        show: [],
      },
      {
        id: 'total',
        do: 'Selecciona a Jorge Benítez (DNI 10928374).',
        fields: [{ label: 'Cliente a cobrar', value: 'Jorge Benítez' }],
        say:
          '• Antes de editar, verificamos que su lista vencida suma S/ 313.74.\n'
          + '• La lista usa la TEA 18.50 % y mora 3.50 % pactadas en su corte.',
        show: ['Antes: S/ 313.74 (TEA 18.50 % · Mora 3.50 %)'],
      },
      {
        id: 'editar',
        do: 'Abre "Editar" de Jorge (/store/clients/33333333-3333-4333-8333-000000000003/edit).',
        say:
          '• Entramos a las condiciones de Jorge para subir sus tasas futuras.\n'
          + '• El cambio solo afectará compras nuevas registradas desde hoy.',
        show: [],
      },
      {
        id: 'tasas',
        do: 'Cambia compensatoria a 30 % y moratoria a 10 %, y pulsa "Guardar cambios".',
        fields: [
          { label: 'Tasa compensatoria', value: '30' },
          { label: 'Tasa moratoria', value: '10' },
        ],
        press: 'Guardar cambios',
        say:
          '• Guardamos las nuevas tasas con la confirmación de consentimiento.\n'
          + '• Ahora volvemos a Cobrar para comparar el saldo.',
        show: ['Condiciones actualizadas a 30 % / 10 %'],
      },
      {
        id: 'volver',
        do: 'Vuelve a "Cobrar" (/store/collections).',
        say:
          '• Regresamos a Cobrar tras guardar el cambio.\n'
          + '• Seleccionaremos de nuevo a Jorge para verificar su lista ya emitida.',
        show: [],
      },
      {
        id: 'jorge',
        do: 'Selecciona de nuevo a Jorge Benítez.',
        fields: [{ label: 'Cliente a cobrar', value: 'Jorge Benítez' }],
        say:
          '• El saldo sigue exactamente en S/ 313.74 con sus tasas históricas.\n'
          + '• El sistema protege al cliente de cambios retroactivos.',
        show: ['Después: sigue S/ 313.74 con TEA 18.50 % · Mora 3.50 %'],
      },
    ],
    show: ['Corte emitido de Jorge inalterado: S/ 313.74 antes y después'],
    covers: ['Prueba 6c', 'Verificación a'],
    minutes: 1.5,
  },
  {
    id: 'extra-bloqueo-linea',
    section: 'Extra · Control de riesgo',
    title: 'Bloqueo POS por línea, intereses y mora > 30 d',
    window: 'tienda',
    route: '/store/pos',
    extraOnly: true,
    optional: true,
    say:
      '• El punto de venta valida en vivo tanto el disponible incluyendo intereses como el bloqueo por atraso.\n'
      + '• Mostramos los tres escenarios directamente en /store/pos.',
    actions: [
      {
        id: 'abrir',
        do: 'Abre "Vender" (/store/pos).',
        say:
          '• Abrimos el punto de venta para demostrar el control de línea en tiempo real.\n'
          + '• Probaremos primero un exceso de cupo y luego un cliente bloqueado.',
        show: [],
      },
      {
        id: 'carlos',
        do: 'Selecciona a Carlos Ramos.',
        fields: [{ label: 'Cliente', value: 'Carlos Ramos' }],
        say:
          '• Carlos tiene S/ 800.00 disponibles para comprar.\n'
          + '• Vamos a probar exceder su línea con dos frigobares.',
        show: ['Carlos: disponible S/ 800.00'],
      },
      {
        id: 'exceso',
        do: 'Agrega ELE-003 (S/ 540.00) y cambia la cantidad a 2 (S/ 1,080.00).',
        fields: [
          { label: 'Buscar producto', value: 'ELE-003' },
          { label: 'Cantidad (fila del carrito)', value: '2' },
        ],
        say:
          '• Al pasar a 2 unidades (S/ 1,080.00), aparece "Línea insuficiente" y se deshabilita el botón.\n'
          + '• El disponible descuenta capital e intereses vigentes en cada evaluación.',
        show: ['2 × 540 = S/ 1,080.00 > S/ 800.00 · Botón bloqueado'],
      },
      {
        id: 'jorge',
        do: 'Cancela el carrito y selecciona a Jorge Benítez para mostrar el bloqueo por > 30 días de atraso.',
        fields: [{ label: 'Cliente', value: 'Jorge Benítez' }],
        say:
          '• Con Jorge el sistema bloquea la venta incluso antes de añadir productos.\n'
          + '• Todo cliente con más de 30 días de atraso queda bloqueado automáticamente.',
        show: ['Jorge: Cliente BLOQUEADO (> 30 días de atraso)'],
      },
    ],
    show: ['Línea insuficiente (Carlos) y Bloqueo automático (Jorge)'],
    covers: ['Prueba 4', 'Prueba 6c'],
    minutes: 1.5,
  },
  {
    id: 'extra-sin-conexion',
    section: 'Extra · Resiliencia',
    title: 'Modo sin conexión y cálculo local idéntico',
    window: 'tienda',
    route: '/store/pos',
    extraOnly: true,
    optional: true,
    mutates: true,
    say:
      '• Si la bodega pierde internet, puede seguir vendiendo con la cola local y el motor financiero 360/30.\n'
      + '• Al volver la red, el servidor revalida línea, precios y sincroniza la venta.',
    actions: [
      {
        id: 'abrir',
        do: 'Abre "Vender" (/store/pos) y abre DevTools (F12 -> Network -> Offline).',
        say:
          '• Abrimos el punto de venta con la red activa para cachear el catálogo y clientes.\n'
          + '• Luego cortamos la red en DevTools para simular una caída de internet.',
        show: ['Banner: Modo sin conexión activo'],
      },
      {
        id: 'cliente',
        do: 'Selecciona a Elena Vargas desde los datos locales.',
        fields: [{ label: 'Cliente', value: 'Elena Vargas' }],
        say:
          '• Elegimos a Elena usando los datos cacheados en el navegador.\n'
          + '• Sus condiciones crediticias siguen disponibles sin red.',
        show: [],
      },
      {
        id: 'encolar',
        do: 'Agrega LAC-003 en Pago único y pulsa "Guardar compra en cola offline".',
        fields: [
          { label: 'Buscar producto', value: 'LAC-003' },
          { label: 'Modalidad de pago', value: 'Pago unico' },
        ],
        press: 'Guardar compra en cola offline',
        say:
          '• La venta queda en cola local con el indicador de 1 pendiente.\n'
          + '• También el Simulador sigue calculando al céntimo con el motor local 360/30.',
        show: ['Cola offline: 1 pendiente'],
      },
      {
        id: 'online',
        do: 'Restaura Network -> "No throttling" y confirma la sincronización (REC-9107).',
        say:
          '• Al volver internet, la venta se envía automáticamente y se confirma el ticket.\n'
          + '• El backend revalida el disponible antes de persistirla.',
        show: ['Venta sincronizada · Ticket confirmado'],
      },
    ],
    show: ['Cola offline 72 h + Sincronización automática'],
    covers: ['Modo offline'],
    minutes: 1.5,
  },
];
