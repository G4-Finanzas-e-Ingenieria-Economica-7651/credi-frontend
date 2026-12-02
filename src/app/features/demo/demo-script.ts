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
 * Presenter script for the live demo. Index in this array is the step number used for automatic
 * restore points (`paso-<index>`). Figures match the expo data with system date 03/12/2026.
 */
export const DEMO_SCRIPT: readonly DemoStep[] = [
  {
    id: 'preparacion',
    section: 'Antes de empezar',
    title: 'Dejar todo listo (no se comparte)',
    window: 'preparacion',
    say: 'Nada de esto se ve. Prepara las ventanas, respira y arranca cuando el servidor esté listo.',
    actions: [
      {
        id: 'clave',
        do: 'En esta consola pulsa "Clave demo" y pega la clave (solo la primera vez en esta computadora).',
      },
      {
        id: 'servidor',
        do: 'Espera "Servidor listo" (si no aparece, pulsa "Despertar servidor"; Render tarda hasta 1 minuto).',
        show: ['Fecha del sistema 03/12/2026 con la hora real'],
      },
      {
        id: 'reiniciar',
        do: 'Pulsa "Reiniciar demo" y confirma: partes de los datos de la expo.',
      },
      {
        id: 'ventanas',
        do: 'Ventana 1 (la que compartes): pestaña 1 "Tienda" y pestaña 2 "María", ambas en /login. '
          + 'Ventana 2: esta consola, en la segunda pantalla.',
        say: 'No marques "Recordar sesión" en ninguna pestaña: así cada pestaña mantiene su propia sesión.',
      },
      {
        id: 'compartir',
        do: 'Comparte solo la Ventana 1, deja activa la pestaña "Tienda" y pon el zoom al 110 %.',
      },
    ],
    show: ['Servidor listo · 03/12/2026 · hora real'],
    minutes: 3,
  },
  {
    id: 'login-tienda',
    section: 'Inicio',
    title: 'Entrar como la bodega',
    window: 'tienda',
    route: '/login',
    login: TIENDA,
    say: 'Buenas tardes. Credi digitaliza el cuaderno de fiado de la bodega: la tienda da crédito a sus '
      + 'clientes y el sistema calcula intereses, cortes, mora y pagos con las reglas financieras peruanas. '
      + 'Voy a mostrarlo con el día de hoy, 3 de diciembre.',
    actions: [
      {
        id: 'perfiles',
        do: 'Pestaña "Tienda": se abre el login.',
        say: 'Hay un solo acceso con tres perfiles: la tienda que vende, el cliente que consulta su deuda '
          + 'y el administrador de la plataforma.',
        show: ['Perfiles: Tienda · Cliente · Admin.'],
      },
      {
        id: 'credenciales',
        do: 'Se cargan las credenciales de la bodega.',
        fields: [
          { label: 'Perfil', value: 'Tienda' },
          { label: 'Usuario o correo', value: TIENDA.user },
          { label: 'Contraseña', value: TIENDA.password },
        ],
        press: 'Iniciar sesión',
        say: 'Entro como Bodega Don José.',
      },
    ],
    show: ['Un login, tres perfiles: Tienda · Cliente · Admin.'],
    ifAsked: [
      {
        q: '¿Qué fecha usa el sistema?',
        a: 'La fecha y hora reales de Lima. Todos los cálculos se hacen al día de hoy, 03/12/2026.',
      },
    ],
    minutes: 1,
  },
  {
    id: 'clientes-exigible-hoy',
    section: 'Tienda · Clientes',
    title: 'Cuánto cobrar hoy a cada cliente',
    window: 'tienda',
    route: '/store/clients',
    say: 'Lo primero que la bodega necesita saber es a quién cobrarle hoy. Cada tarjeta separa lo exigible '
      + 'hoy de lo que vence más adelante.',
    actions: [
      {
        id: 'tarjetas',
        do: 'Se abre "Clientes". Señala el chip "Exigible hoy" de cada tarjeta.',
        say: 'María tiene 143.19 exigibles: su lista venció el 28 de noviembre y hoy lleva 5 días de atraso. '
          + 'Jorge supera los 30 días de atraso, por eso está bloqueado. Carlos, Elena y Luis están al día.',
        show: [
          'María (CLI-001): Exigible hoy S/ 143.19 · "Con atraso · 5 d"',
          'Jorge (CLI-003): S/ 313.74 · Bloqueado',
          'Carlos, Elena y Luis: S/ 0.00 · "Al día"',
        ],
      },
      {
        id: 'filtros',
        do: 'Toca "Con atraso", luego "Bloqueados" (espera a que cambien las tarjetas) y vuelve a "Todos".',
        say: 'Con los filtros la bodega arma su ruta de cobranza del día.',
      },
    ],
    show: [
      'María: Exigible hoy S/ 143.19 · con atraso 5 días',
      'Jorge: S/ 313.74 · bloqueado',
      'Carlos, Elena y Luis: S/ 0.00',
    ],
    ifAsked: [
      {
        q: '¿Qué significa "exigible hoy"?',
        a: 'Es lo que el cliente ya está obligado a pagar a la fecha: las listas cuya fecha de pago ya llegó, '
          + 'con sus intereses calculados hasta hoy. No incluye cuotas ni compras que vencen después.',
      },
      {
        q: '¿Por qué María tiene 143.19 si debe más?',
        a: 'Su deuda total es 425.17, pero hoy solo le es exigible la lista que venció el 28/11 (143.19). '
          + 'Lo siguiente vence el 28/12: S/ 128.61; el resto son cuotas posteriores.',
      },
      {
        q: '¿Cuándo se bloquea un cliente?',
        a: 'Automáticamente cuando tiene más de 30 días de atraso, o si la tienda lo bloquea a mano. '
          + 'Jorge venció el 28/09: hoy lleva 66 días.',
      },
    ],
    covers: ['Verificación f', 'Prueba 8'],
    minutes: 1.5,
  },
  {
    id: 'nuevo-cliente-topes-bcrp',
    section: 'Tienda · Nuevo cliente',
    title: 'Topes BCRP y tasa nominal',
    window: 'tienda',
    route: '/store/clients/new',
    say: 'Al dar de alta un cliente se pactan su línea, su día de corte, su día de pago y sus tasas. '
      + 'El sistema no deja pactar nada fuera de la ley.',
    actions: [
      {
        id: 'dni',
        do: 'Se abre "Nuevo cliente" y se escribe un DNI incompleto.',
        fields: [{ label: 'DNI / CE', value: '1234' }],
        say: 'Primero, el documento: un DNI debe tener exactamente 8 dígitos.',
        show: ['"el DNI debe tener exactamente 8 dígitos numéricos"'],
      },
      {
        id: 'tope-compensatorio',
        do: 'Se carga una tasa compensatoria absurda.',
        fields: [
          { label: 'Tasa compensatoria', value: 'Efectiva · Anual · 500' },
        ],
        say: 'Si intento pactar 500 % anual, el sistema lo rechaza: supera el tope del BCRP vigente.',
        show: ['"Supera el tope BCRP vigente (114.68 %)"'],
      },
      {
        id: 'tope-moratorio',
        do: 'Se carga una tasa moratoria por encima del tope.',
        fields: [{ label: 'Tasa moratoria', value: 'Efectiva · Anual · 36' }],
        say: 'Lo mismo con la mora: el tope moratorio vigente es 17.20 %.',
        show: ['"Mora (36.00 %) supera tope BCRP (17.20 %)"'],
      },
      {
        id: 'tasa-nominal',
        do: 'La compensatoria pasa a nominal con capitalización diaria.',
        fields: [
          { label: 'Tasa compensatoria', value: 'Nominal · Anual · 36' },
          { label: 'Capitalización', value: 'Diaria' },
        ],
        say: 'Si la tienda pacta una tasa nominal, el sistema la convierte al instante a efectiva, '
          + 'porque es la base para comparar con el tope y calcular cuotas.',
        show: ['TNA 36 % cap. diaria → TEA equivalente 43.3071610 %'],
      },
      {
        id: 'salir',
        do: 'Abre un "?" de ayuda y sal con la flecha atrás sin guardar.',
        say: 'Cada campo trae su ayuda; no guardo este cliente.',
      },
    ],
    show: ['Topes: compensatoria 114.68 % · moratoria 17.20 %', 'TNA 36 % cap. diaria → TEA 43.3071610 %'],
    ifAsked: [
      {
        q: '¿De dónde salen los topes?',
        a: 'Del BCRP, que fija la tasa máxima para créditos de consumo por semestre. El administrador los '
          + 'publica: hoy rigen 114.68 % compensatoria y 17.20 % moratoria, del 01/11/2026 al 30/04/2027.',
      },
      {
        q: '¿Por qué 17.20 % y no 17.202 %?',
        a: 'El tope moratorio es el 15 % del compensatorio. Lo truncamos a dos decimales para no excederlo nunca.',
      },
      {
        q: '¿Cómo se pasa de nominal a efectiva?',
        a: 'TEA = (1 + TNA/m)^m − 1, con m periodos de capitalización en el año comercial de 360 días. '
          + 'Con capitalización diaria: (1 + 0.36/360)^360 − 1 = 43.3071610 %.',
      },
    ],
    covers: ['Prueba 1', 'Prueba 3'],
    minutes: 2,
  },
  {
    id: 'elena-tasa-nominal',
    section: 'Tienda · Clientes',
    title: 'Elena: tasa nominal con capitalización diaria',
    window: 'tienda',
    route: '/store/clients',
    say: 'Elena es una clienta real de este caso: pactó una tasa nominal anual del 24 % con capitalización diaria.',
    actions: [
      {
        id: 'abrir',
        do: 'Se abre "Editar condiciones" de Elena (CLI-004).',
      },
      {
        id: 'tasas',
        do: 'Baja a "Tasas pactadas".',
        say: 'El sistema muestra su equivalente efectiva anual y la mensual, que es la que usa para sus cuotas.',
        show: ['TNA 24 % cap. diaria → TEA equivalente 27.1147500 %', 'TEM equivalente (360/30) 2.0194542 %'],
      },
      {
        id: 'salir',
        do: 'Sal con la flecha atrás sin guardar.',
      },
    ],
    show: ['TEA equivalente 27.1147500 %', 'TEM equivalente 2.0194542 %'],
    ifAsked: [
      { q: '¿Por qué la tarjeta dice 27.11 %?', a: 'Es la misma TEA redondeada a dos decimales para mostrarla.' },
      {
        q: '¿Cómo sale la TEM?',
        a: 'TEM = (1 + TEA)^(30/360) − 1 = 2.0194542 %, con mes comercial de 30 días.',
      },
    ],
    covers: ['Prueba 3'],
    minutes: 1,
  },
  {
    id: 'catalogo-doble-precio',
    section: 'Tienda · Catálogo',
    title: 'Precio al contado y precio a crédito',
    window: 'tienda',
    route: '/store/catalog',
    say: 'Cada producto tiene dos precios: al contado y a crédito. Toda venta a crédito usa el precio a crédito.',
    actions: [
      {
        id: 'ele-003',
        do: 'Se abre "Catálogo" y se busca ELE-003.',
        fields: [{ label: 'Buscar', value: 'ELE-003' }],
        show: ['ELE-003 Frigobar 93 L: Contado 510.00 · Crédito 540.00'],
      },
      {
        id: 'can-001',
        do: 'Se busca CAN-001.',
        fields: [{ label: 'Buscar', value: 'CAN-001' }],
        say: 'Este es el producto que Elena va a comprar en cuotas en un momento.',
        show: ['CAN-001: Crédito 180.00'],
      },
    ],
    show: ['ELE-003: 510.00 / 540.00', 'CAN-001: 180.00'],
    ifAsked: [
      {
        q: '¿Hay productos caros?',
        a: 'Sí, de S/ 150 a más de S/ 500: CAN-001 180, ELE-001 240, ELE-002 420 y ELE-003 540.',
      },
    ],
    covers: ['Prueba 2'],
    minutes: 1,
  },
  {
    id: 'pos-bloqueos',
    section: 'Tienda · Vender',
    title: 'La línea se controla en vivo',
    window: 'tienda',
    route: '/store/pos',
    say: 'En el punto de venta el sistema controla la línea de crédito mientras se arma el carrito.',
    actions: [
      {
        id: 'carlos',
        do: 'Se abre "Vender" con Carlos Ramos y el frigobar ELE-003 en el carrito.',
        fields: [
          { label: 'Cliente', value: 'Carlos Ramos' },
          { label: 'Buscar producto', value: 'ELE-003' },
        ],
        say: 'Carlos tiene 800 soles disponibles y el frigobar cuesta 540 a crédito: alcanza.',
        show: ['Carlos: disponible S/ 800.00'],
      },
      {
        id: 'cantidad',
        do: 'La cantidad pasa a 2.',
        fields: [{ label: 'Cantidad (fila del carrito)', value: '2' }],
        say: 'Si pide dos, ya son 1,080 soles: el sistema avisa al instante y bloquea el botón.',
        show: ['Carlos: disponible S/ 800.00 → 2 × 540 lo supera', '"Linea insuficiente" · botón deshabilitado'],
      },
      {
        id: 'cancelar',
        do: 'La cantidad vuelve a 1.',
        fields: [{ label: 'Cantidad (fila del carrito)', value: '1' }],
        press: 'Cancelar',
        show: [],
      },
      {
        id: 'jorge',
        do: 'Se elige a Jorge Benítez.',
        fields: [{ label: 'Cliente', value: 'Jorge Benítez' }],
        say: 'Y a un cliente bloqueado no se le puede vender a crédito.',
        show: ['"Cliente BLOQUEADO"'],
      },
    ],
    show: ['Carlos: disponible S/ 800.00 → 2 × 540 lo supera', 'Jorge: "Cliente BLOQUEADO"'],
    ifAsked: [
      {
        q: '¿Y María, que también tiene atraso?',
        a: 'María lleva 5 días de atraso: puede seguir comprando dentro de su disponible (74.83). '
          + 'El bloqueo automático es con más de 30 días.',
      },
      {
        q: '¿La línea considera intereses?',
        a: 'Sí: el disponible descuenta toda la deuda vigente, incluidos los intereses ya generados.',
      },
    ],
    covers: ['Prueba 4', 'Prueba 6c'],
    minutes: 1.5,
  },
  {
    id: 'pos-compra-en-cuotas',
    section: 'Tienda · Vender',
    title: 'Compra en 3 cuotas con gracia',
    window: 'tienda',
    route: '/store/pos',
    say: 'Ahora una compra en cuotas: Elena se lleva la canasta CAN-001 de 180 soles en 3 cuotas.',
    actions: [
      {
        id: 'carrito',
        do: 'Se elige a Elena Vargas y se agrega CAN-001.',
        show: [],
        fields: [
          { label: 'Cliente', value: 'Elena Vargas' },
          { label: 'Buscar producto', value: 'CAN-001' },
        ],
      },
      {
        id: 'cuotas',
        do: 'Se elige "En cuotas" con 3 cuotas y gracia hasta el pago del ciclo.',
        fields: [
          { label: 'Modalidad de pago', value: 'En cuotas' },
          { label: 'Numero de cuotas', value: '3' },
          { label: 'Aplicar periodo de gracia hasta pago del ciclo', value: 'Sí' },
        ],
        say: 'Hoy es 3 de diciembre. Su ciclo corta el 17 y paga el 28, así que la primera fecha de pago es '
          + 'el 28 de diciembre: 25 días de gracia en los que el capital se capitaliza.',
        show: ['P\' = S/ 183.02', '3 × S/ 63.49', 'TCEA 26.7691901 %'],
      },
      {
        id: 'auditoria',
        do: 'Recorre el panel "Auditoría financiera (Método francés)".',
        say: 'Este panel muestra el cálculo completo: el capital al final de la gracia, la tasa mensual y la cuota fija.',
        show: [
          'Fin de gracia 28/12/2026 (25 días) → P\' = S/ 183.02',
          'TEM 2.0194542 % · cuota R = S/ 63.49',
          'TCEA (sin comisiones) 26.7691901 %',
        ],
      },
      {
        id: 'cronograma',
        do: 'Abre el cronograma.',
        press: 'Ver cronograma (3 cuotas)',
        say: 'Tres cuotas iguales de 63.49 el 28 de enero, febrero y marzo, y el saldo termina en cero.',
        show: ['3 × S/ 63.49 · 28/01, 28/02 y 28/03/2027 · saldo final 0.00'],
      },
      {
        id: 'registrar',
        do: 'Registra la compra.',
        press: 'Registrar compra a credito',
        say: 'Queda registrada con su ticket.',
        show: ['Compra registrada · REC-9106'],
      },
    ],
    show: ['P\' = S/ 183.02', '3 × S/ 63.49', 'TCEA 26.7691901 %', 'REC-9106'],
    ifAsked: [
      {
        q: '¿Qué es el periodo de gracia?',
        a: 'Los días entre la compra y la primera fecha de pago del ciclo. No se paga nada, pero el capital '
          + 'gana interés: P\' = 180 × (1 + TED)^25 = 183.02.',
      },
      {
        q: '¿Cómo sale la cuota?',
        a: 'Método francés: R = P\' · i / (1 − (1 + i)^−n), con i = TEM 2.0194542 % y n = 3. Da 63.49.',
      },
      {
        q: '¿Por qué la TCEA no es igual a la TEA?',
        a: 'La TCEA es la TIR de los pagos en sus fechas reales, en base 360. Refleja el costo efectivo del '
          + 'cronograma completo, con la gracia incluida; aquí no hay comisiones.',
      },
      {
        q: '¿Qué es el saldo insoluto?',
        a: 'El capital que falta pagar después de cada cuota. En la última llega a 0.00.',
      },
    ],
    covers: ['Prueba 5', 'Verificación b'],
    mutates: true,
    minutes: 2.5,
  },
  {
    id: 'simulador-motor-local',
    section: 'Tienda · Simulador',
    title: 'Mismo resultado al céntimo, con o sin internet',
    window: 'tienda',
    route: '/store/simulator',
    say: 'El simulador permite probar cualquier escenario antes de vender.',
    actions: [
      {
        id: 'parametros',
        do: 'Se abre "Simulador" con parámetros libres.',
        fields: [
          { label: 'Cliente', value: 'Parámetros personalizados (simulación libre)' },
          { label: 'Tipo tasa · Plazo tasa · Tasa (%)', value: 'Efectiva · Mensual · 0.50' },
          { label: 'Monto', value: '501' },
          { label: 'Cuotas', value: '3' },
          { label: 'Aplicar dias de gracia del ciclo', value: 'No' },
        ],
      },
      {
        id: 'calcular',
        do: 'Calcula el cronograma.',
        press: 'Calcular cronograma',
        say: 'Este mismo motor también corre dentro del navegador cuando no hay internet, y da exactamente '
          + 'el mismo resultado que el servidor.',
        show: ['TEM 0.5000000 %', 'Interés cuota 1 = 2.51 · última cuota 168.68 · total 506.02'],
      },
    ],
    show: ['2.51 · 168.68 · 506.02'],
    ifAsked: [
      {
        q: '¿Cómo sabes que los dos motores coinciden?',
        a: 'Ambos usan año comercial 360/30 y redondeo HALF_UP, y hay pruebas automáticas que los comparan.',
      },
    ],
    covers: ['Verificación c'],
    minutes: 1.5,
  },
  {
    id: 'modo-sin-conexion',
    section: 'Tienda · Sin conexión',
    title: 'Vender aunque se caiga el internet',
    window: 'tienda',
    route: '/store/pos',
    say: 'En una bodega el internet se cae. Credi sigue vendiendo sin conexión.',
    actions: [
      {
        id: 'offline',
        do: 'F12 → pestaña "Network" → "Offline".',
        show: ['Banner "Modo sin conexion activo. Lectura local disponible."'],
      },
      {
        id: 'venta',
        do: 'Se arma una venta a Elena al pago único.',
        fields: [
          { label: 'Cliente', value: 'Elena Vargas' },
          { label: 'Buscar producto', value: 'LAC-003' },
          { label: 'Modalidad de pago', value: 'Pago unico' },
        ],
        press: 'Guardar compra en cola offline',
        show: ['Chip "1 pendiente"'],
      },
      {
        id: 'online',
        do: 'Network → "No throttling": se sincroniza sola (o pulsa "Sincronizar ahora").',
        say: 'Al volver la red, la venta se envía sola y el servidor la valida otra vez.',
        show: ['"Sincronizacion completada: 1 venta enviada." · Ticket REC-9107'],
      },
    ],
    show: ['1 pendiente → sincronizada · REC-9107'],
    ifAsked: [
      {
        q: '¿Qué pasa si la venta ya no es válida al sincronizar?',
        a: 'El servidor vuelve a validar línea y precios; la cola acepta ventas de hasta 72 horas.',
      },
    ],
    covers: ['Modo offline'],
    optional: true,
    mutates: true,
    minutes: 2,
  },
  {
    id: 'listas-al-corte',
    section: 'Tienda · Listas al corte',
    title: 'Corte en vivo y la lista de María',
    window: 'tienda',
    route: '/store/cutoffs',
    say: 'Cada cliente tiene un día de corte. Al llegar el corte se cierra el ciclo: todas sus compras '
      + 'hasta esa hora forman una lista, que se paga en su día de pago.',
    actions: [
      {
        id: 'ciclo-luis',
        do: 'Se abre "Listas al corte" en el ciclo del 02/12/2026.',
        say: 'Luis corta los días 2 a las 23:59. Su ciclo cerró anoche y su lista todavía no existe.',
        show: [],
      },
      {
        id: 'generar',
        do: 'Genera la lista ahora.',
        press: 'Generar listas del corte',
        say: 'El sistema toma sus dos compras del ciclo y calcula el interés compensatorio hasta su fecha '
          + `de pago, el 12 de diciembre. Luis debe S/ ${LUIS.capital} de capital y S/ ${LUIS.interes} de interés.`,
        show: [
          'REC-9052: 72.90 + 0.76 (22 días) · REC-9098: 54.20 + 0.28 (11 días)',
          `Luis (CLI-005): total S/ ${LUIS.total} · Pagar hasta el 12/12/2026`,
        ],
      },
      {
        id: 'ciclo-maria',
        do: 'Se cambia al ciclo del 17/11/2026 y se abre a María (CLI-001).',
        say: 'Esta es la lista de María de su corte del 17 de noviembre. Venció el 28 y no la pagó.',
        show: ['Pagar hasta el 28/11/2026 · TEA 18.50 % · mora TEA 3.50 %', 'Total a pagar hoy S/ 143.19'],
      },
    ],
    show: [`Luis: lista generada en vivo · S/ ${LUIS.total} al 12/12`, 'María: S/ 143.19'],
    ifAsked: [
      {
        q: '¿Qué es el corte?',
        a: 'El cierre del ciclo de compras de un cliente, en su día y hora de corte. Lo comprado hasta ese '
          + 'momento entra en la lista; lo comprado después, en la del siguiente ciclo.',
      },
      {
        q: '¿Cuándo vence una lista?',
        a: 'En el día de pago pactado. María corta el 17 y paga el 28; Luis corta el 2 y paga el 12.',
      },
      {
        q: '¿Si Luis compra hoy?',
        a: 'Esa compra ya es del siguiente ciclo: corte el 02/01/2027 y pago el 12/01/2027.',
      },
      {
        q: '¿Por qué la lista de Luis no es exigible hoy?',
        a: 'Porque su fecha de pago es el 12/12. Hasta ese día está "por vencer" y no genera mora.',
      },
      {
        q: '¿Cómo sale el interés de Luis?',
        a: 'Cada compra al pago único gana interés compensatorio a su TEA de 18.50 % desde su fecha hasta el '
          + '12/12: REC-9052 del 20/11 (22 días) da 0.76 y REC-9098 del 01/12 (11 días) da 0.28.',
      },
    ],
    covers: ['Prueba 8'],
    mutates: true,
    minutes: 2,
  },
  {
    id: 'estado-de-cuenta',
    section: 'Tienda · Cuentas',
    title: 'Estado de cuenta y PDF',
    window: 'tienda',
    route: '/store/accounts',
    say: 'El estado de cuenta junta todo lo del cliente en un solo lugar.',
    actions: [
      {
        id: 'maria',
        do: 'Se abre "Cuentas" con María.',
        fields: [{ label: 'Cliente consultado', value: 'María Mendoza' }],
        say: 'Separa lo que debe pagar hoy de lo que viene, y explica cómo se imputa cada sol.',
        show: [
          'TOTAL A PAGAR HOY S/ 143.19',
          'Por vencer S/ 128.61 · Vence 28/12/2026 · Proyectado · 2 obligaciones',
          'Línea 500.00 · Disponible 74.83',
        ],
      },
      {
        id: 'pdf',
        do: 'Descarga el PDF y ábrelo.',
        press: 'PDF',
        say: 'El PDF trae exactamente las mismas cifras.',
        show: ['"Próximo vencimiento (28/12/2026): S/ 128.61"'],
      },
    ],
    show: ['Hoy S/ 143.19', 'Por vencer S/ 128.61 al 28/12', 'Disponible 74.83'],
    ifAsked: [
      {
        q: '¿Qué es "por vencer"?',
        a: 'Lo que ya está programado pero cuya fecha de pago aún no llega: la cuota 2 de REC-8102 (103.84) '
          + 'y la cuota 1 de REC-8921 (24.77), que vencen el 28/12.',
      },
      {
        q: '¿Por qué dice "proyectado"?',
        a: 'Porque esa lista se genera recién en el corte del 17/12; mientras tanto se muestra la proyección.',
      },
      {
        q: '¿Cómo sale el disponible?',
        a: 'Línea 500.00 menos toda la deuda vigente de María (425.17) = 74.83.',
      },
    ],
    covers: ['Prueba 8', 'Verificación e'],
    minutes: 1.5,
  },
  {
    id: 'portal-maria',
    section: 'Cliente · Portal',
    title: 'Lo que ve María',
    window: 'cliente',
    route: '/login',
    login: MARIA,
    say: 'Ahora, lo que ve la clienta desde su celular o computadora.',
    actions: [
      {
        id: 'pestana',
        do: 'Cambia a la pestaña "María".',
        show: [],
      },
      {
        id: 'credenciales',
        do: 'Se cargan las credenciales de María.',
        fields: [
          { label: 'Perfil', value: 'Cliente' },
          { label: 'Usuario o correo', value: MARIA.user },
          { label: 'Contraseña', value: MARIA.password },
        ],
        press: 'Iniciar sesión',
        show: ['Hoy S/ 143.19', 'Por vencer S/ 128.61', 'Disponible 74.83'],
      },
      {
        id: 'resumen',
        do: 'Señala las tarjetas de arriba y "Mis condiciones".',
        say: 'En diez segundos María sabe cuánto debe hoy, qué le vence después y cuánto crédito le queda.',
        show: [
          'Debes pagar hoy S/ 143.19 (mora 0.07 · compensatorio 5.09 · capital 138.03)',
          'Por vencer S/ 128.61 · vence 28/12/2026',
          'Crédito disponible S/ 74.83 de una línea de 500.00',
        ],
      },
    ],
    show: ['Hoy S/ 143.19', 'Por vencer S/ 128.61', 'Disponible 74.83'],
    covers: ['Prueba 9', 'Verificación e'],
    minutes: 1.5,
  },
  {
    id: 'cobranza-detalle',
    section: 'Tienda · Cobrar',
    title: 'Mora y compensatorio en paralelo',
    window: 'tienda',
    route: '/store/collections',
    say: 'Vamos a cobrarle a María. Antes, veamos cómo se compone lo que debe.',
    actions: [
      {
        id: 'maria',
        do: 'Vuelve a la pestaña "Tienda": se abre "Cobrar" con María.',
        fields: [{ label: 'Cliente a cobrar', value: 'María' }],
        say: 'Estas son sus tasas pactadas y cada obligación de la lista con sus fechas y días.',
        show: ['Tasas: "TEA 18.50%" · "Mora: TEA 3.50%"'],
      },
      {
        id: 'imputacion',
        do: 'Lee la tarjeta "Imputación" de arriba a abajo.',
        say: 'Al vencer, el interés compensatorio no se detiene: sigue corriendo por los días de atraso, '
          + 'y además corre la mora. Son dos intereses distintos sobre el capital vencido.',
        show: ['Mora 0.07 + comp. 4.75 + atraso (5 días) 0.34 + capital 138.03 = S/ 143.19'],
      },
      {
        id: 'puntual',
        do: 'Fecha de evaluación al día del vencimiento.',
        fields: [{ label: 'Fecha de evaluación', value: '28/11/2026' }],
        press: 'Recalcular',
        say: 'Si hubiera pagado puntual, el 28 de noviembre, no habría mora.',
        show: ['Al 28/11: S/ 142.78 · mora 0.00'],
      },
      {
        id: 'tarde',
        do: 'Fecha de evaluación 15 días después del vencimiento.',
        fields: [{ label: 'Fecha de evaluación', value: '13/12/2026' }],
        press: 'Recalcular',
        say: 'Y si paga recién el 13 de diciembre, con 15 días de atraso, la deuda sube.',
        show: ['Al 13/12 (15 días de atraso): S/ 143.99'],
      },
      {
        id: 'hoy',
        do: 'Fecha de evaluación de vuelta a hoy.',
        fields: [{ label: 'Fecha de evaluación', value: '03/12/2026' }],
        press: 'Recalcular',
        show: ['Hoy: S/ 143.19'],
      },
    ],
    show: ['0.07 + 4.75 + 0.34 + 138.03 = 143.19', '28/11 → 142.78', '13/12 → 143.99'],
    ifAsked: [
      {
        q: '¿Qué es el interés compensatorio?',
        a: 'El precio por usar el dinero del crédito, a la tasa pactada (TEA 18.50 % para María). '
          + 'Corre desde la compra hasta el pago, incluso después del vencimiento.',
      },
      {
        q: '¿Qué es el interés moratorio?',
        a: 'La penalidad por pagar tarde, a la tasa moratoria pactada (TEA 3.50 %). Corre solo desde el día '
          + 'siguiente al vencimiento y se suma al compensatorio.',
      },
      {
        q: '¿Qué ítems tiene la lista de María?',
        a: 'La cuota 1/3 de REC-8102 (51 días hasta el vencimiento + 5 de atraso) y la compra REC-8840 '
          + '(24 días + 5 de atraso).',
      },
      {
        q: '¿Tiene que pagar también lo del 28/12?',
        a: 'No. Pagar lo vencido nunca obliga a adelantar lo que vence después.',
      },
    ],
    covers: ['Prueba 6a', 'Prueba 6b', 'Prueba 6d'],
    minutes: 2.5,
  },
  {
    id: 'ticket-pendiente',
    section: 'Tienda · Cobrar',
    title: 'Imprimir el ticket antes de cobrar',
    window: 'tienda',
    route: '/store/collections',
    say: 'Antes de cobrar, la bodega entrega el ticket con el detalle exacto de lo que se paga.',
    actions: [
      {
        id: 'imprimir',
        do: 'Abre la vista de impresión y luego ciérrala con "Cancelar".',
        press: 'Imprimir ticket',
        show: ['Ticket de deuda pendiente: S/ 143.19, tasas e ítems', 'Sin menú lateral ni cabecera'],
      },
    ],
    show: ['Ticket S/ 143.19'],
    covers: ['Verificación d'],
    minutes: 0.5,
  },
  {
    id: 'cobro-maria',
    section: 'Tienda · Cobrar',
    title: 'Cobrar por Yape con imputación de ley',
    window: 'tienda',
    route: '/store/collections',
    say: 'María paga por Yape el total vencido.',
    actions: [
      {
        id: 'medio',
        do: 'Se elige "Yape / Plin" como medio de pago.',
        fields: [{ label: 'Medio de pago', value: 'Yape / Plin' }],
        say: 'Con Yape el sistema exige el número de operación; sin él no deja registrar.',
        show: ['Disponible tras el cobro S/ 218.02 (proyectado)'],
      },
      {
        id: 'operacion',
        do: 'Se escribe el número de operación.',
        fields: [{ label: 'N.º de operación', value: '778219' }],
        press: 'Registrar cobro y emitir comprobante',
        say: 'El pago se imputa en el orden de ley: primero la mora, luego el compensatorio y al final el capital.',
        show: [
          'Comprobante PAG-0002 · Cancelado (Art. 1221 C.C.)',
          'Imputación: mora → compensatorio → capital (Art. 1257 C.C.)',
          'Disponible tras el cobro S/ 218.02',
        ],
      },
      {
        id: 'portal',
        do: 'Cambia a la pestaña "María" y recarga (F5).',
        say: 'Y María ya ve cero por pagar hoy; lo del 28 de diciembre sigue igual.',
        show: ['Debes pagar hoy S/ 0.00 · Por vencer S/ 128.61'],
      },
    ],
    show: ['PAG-0002', 'Disponible S/ 218.02', 'Portal: S/ 0.00 hoy'],
    ifAsked: [
      {
        q: '¿Puede pagar solo una parte?',
        a: 'No. Por el Art. 1221 del Código Civil el acreedor no está obligado a aceptar pagos parciales: '
          + 'se cobra el total exigible.',
      },
      {
        q: '¿Qué dice el Art. 1257?',
        a: 'Que el pago se aplica primero a los intereses y después al capital. Aplicamos mora, compensatorio y capital.',
      },
      {
        q: '¿Por qué el disponible sube a 218.02?',
        a: 'Porque se pagó el capital de la lista (138.03) más intereses; la línea se libera por lo pagado.',
      },
    ],
    covers: ['Prueba 8'],
    mutates: true,
    minutes: 1.5,
  },
  {
    id: 'jorge-tasas-pactadas',
    section: 'Tienda · Cobrar',
    title: 'Lo facturado conserva sus tasas',
    window: 'tienda',
    route: '/store/collections',
    say: 'Jorge tiene una lista vencida desde el 28 de septiembre. Veamos qué pasa si la tienda le cambia las tasas.',
    actions: [
      {
        id: 'total',
        do: 'Vuelve a la pestaña "Tienda": se abre "Cobrar" con Jorge Benítez.',
        fields: [{ label: 'Cliente a cobrar', value: 'Jorge Benítez' }],
        show: ['Capital 300.00 + comp. 2.27 + atraso 9.56 + mora 1.91 = S/ 313.74'],
      },
      {
        id: 'editar',
        do: 'Se abre "Editar condiciones" de Jorge con tasas nuevas (la aceptación ya viene marcada).',
        fields: [
          { label: 'Tasa compensatoria', value: '30' },
          { label: 'Tasa moratoria', value: '10' },
        ],
        press: 'Guardar cambios',
        show: ['"Condiciones crediticias actualizadas correctamente."'],
      },
      {
        id: 'volver',
        do: 'Se vuelve a "Cobrar" con Jorge.',
        fields: [{ label: 'Cliente a cobrar', value: 'Jorge Benítez' }],
        say: 'Su deuda no cambia: lo ya facturado conserva las tasas con las que se pactó. '
          + 'Las nuevas solo aplican a compras nuevas.',
        show: ['Sigue S/ 313.74 con "TEA 18.50%" · "Mora: TEA 3.50%"'],
      },
    ],
    show: ['313.74 antes y después del cambio'],
    ifAsked: [
      {
        q: '¿Por qué no se recalcula con la tasa nueva?',
        a: 'Porque la lista se generó con las condiciones vigentes en ese momento. Cambiar las reglas a una '
          + 'deuda ya pactada sería aplicar una tasa que el cliente no aceptó.',
      },
      {
        q: '¿Qué es la casilla de aceptación?',
        a: 'La conformidad del cliente con las nuevas condiciones, válida por medios electrónicos según la Ley 27291.',
      },
    ],
    covers: ['Prueba 6c', 'Verificación a'],
    mutates: true,
    minutes: 2,
  },
  {
    id: 'pago-anticipado',
    section: 'Tienda · Cobrar',
    title: 'Pagar antes cuesta menos',
    window: 'tienda',
    route: '/store/collections',
    say: 'Si un cliente paga antes de su fecha, solo paga los días que realmente usó el crédito.',
    actions: [
      {
        id: 'compra-carlos',
        do: 'Se abre "Vender" con Carlos, CAN-001 y pago único.',
        fields: [
          { label: 'Cliente', value: 'Carlos Ramos' },
          { label: 'Buscar producto', value: 'CAN-001' },
          { label: 'Modalidad de pago', value: 'Pago unico' },
        ],
        press: 'Registrar compra a credito',
        show: ['Compra registrada · S/ 180.00'],
      },
      {
        id: 'cobrar-carlos',
        do: 'Se abre "Cobrar" con Carlos.',
        fields: [{ label: 'Cliente a cobrar', value: 'Carlos Ramos' }],
        say: 'Hoy no le es exigible nada, pero puede adelantar el pago. Compró hoy: cero días, cero intereses.',
        show: ['TOTAL A PAGAR HOY 0.00 · Pago anticipado: 180.00'],
      },
      {
        id: 'liquidar',
        do: 'Liquida en efectivo.',
        press: 'Liquidar anticipadamente → Efectivo → Confirmar liquidación',
        show: ['Carlos liquida S/ 180.00'],
      },
      {
        id: 'elena',
        do: 'Se abre "Cobrar" con Elena y su compra REC-9105.',
        fields: [{ label: 'Cliente a cobrar', value: 'Elena Vargas' }],
        say: 'Elena compró el 24 de noviembre y su fecha de pago es el 28 de diciembre. Si paga hoy, solo '
          + 'paga 9 días de interés y se ahorra 4.06.',
        show: ['REC-9105: 9 días → S/ 241.44 · ahorro S/ 4.06 frente al 28/12'],
      },
    ],
    show: [],
    ifAsked: [
      {
        q: '¿Cómo se calcula el pago anticipado?',
        a: 'Capital más el interés compensatorio de los días transcurridos desde la compra hasta hoy. '
          + 'Se descuentan los intereses de los días que ya no se usarán.',
      },
    ],
    covers: ['Prueba 7'],
    mutates: true,
    minutes: 2,
  },
  {
    id: 'afiliacion-tienda',
    section: 'Público · Afiliación',
    title: 'Una bodega pide su afiliación',
    window: 'tienda',
    route: '/afiliar-tienda',
    say: 'Cualquier bodega puede pedir su afiliación en línea, y el administrador de Credi la revisa.',
    actions: [
      {
        id: 'abrir',
        do: '"Salir" (abajo en el menú) → en el login pulsa "Afiliar mi tienda".',
        show: [],
      },
      {
        id: 'datos',
        do: 'Se cargan los datos de la bodega.',
        show: [],
        fields: [
          { label: 'RUC', value: '20609123456' },
          { label: 'Rubro o giro', value: 'Bodega' },
          { label: 'Razón social', value: 'Bodega La Esquina S.A.C.' },
          { label: 'Nombre comercial', value: 'Bodega La Esquina' },
          { label: 'Dirección del local', value: 'Av. Universitaria 1234, Los Olivos' },
          { label: 'Nombre completo del titular', value: 'Rosa Quispe Huamán' },
          { label: 'DNI del titular', value: '41234567' },
          { label: 'Celular de contacto', value: '987654321' },
          { label: 'Correo del administrador', value: 'rosa@laesquina.pe' },
        ],
        press: 'Enviar solicitud de afiliación',
      },
      {
        id: 'codigo',
        do: 'Usa el código de 6 dígitos de demo.',
        press: 'Completar código → Verificar código',
        show: ['Código de seguimiento AFI-…', 'Chip "En revisión"'],
      },
    ],
    show: ['Solicitud AFI-… en revisión'],
    optional: true,
    mutates: true,
    minutes: 2,
  },
  {
    id: 'admin-sistema',
    section: 'Admin · Plataforma',
    title: 'Topes, tiendas y auditoría',
    window: 'admin',
    route: '/login',
    login: ADMIN,
    say: 'Por último, el administrador de la plataforma.',
    actions: [
      {
        id: 'login',
        do: '"Volver a iniciar sesión" (o "Salir"): se cargan las credenciales del administrador.',
        show: [],
        fields: [
          { label: 'Perfil', value: 'Admin.' },
          { label: 'Usuario o correo', value: ADMIN.user },
          { label: 'Contraseña', value: ADMIN.password },
        ],
        press: 'Iniciar sesión',
      },
      {
        id: 'tiendas',
        do: '"Tiendas": baja hasta "Solicitudes de afiliación" y pulsa "Aprobar" si hiciste el paso anterior.',
        say: 'Aquí se aprueban las bodegas nuevas.',
        show: [],
      },
      {
        id: 'topes',
        do: 'Abre "Topes BCRP".',
        say: 'El administrador publica los topes del BCRP de cada semestre; el sistema aplica el vigente a cada fecha.',
        show: ['Topes PEN: compensatoria 114.68 % · moratoria 17.20 %'],
      },
      {
        id: 'auditoria',
        do: '"Usuarios", luego "Auditoria" → "Consultar bitácora".',
        say: 'Y todo lo que pasó hoy queda en la bitácora: el cobro de María, las compras y el cambio de tasas de Jorge.',
        show: ['Bitácora: cobro de María, compras y "ACTUALIZAR_CREDITO" de Jorge (CLI-003)'],
      },
    ],
    show: ['Topes 114.68 % · 17.20 %', 'Bitácora con lo hecho hoy'],
    covers: ['Prueba 1'],
    minutes: 2,
  },
  {
    id: 'cierre',
    section: 'Cierre',
    title: 'Cierre y preguntas',
    window: 'admin',
    say: 'Credi aplica las reglas financieras peruanas de punta a punta: tasas dentro de los topes del BCRP, '
      + 'cortes y listas, mora e interés compensatorio, imputación de ley y pago anticipado, verificados '
      + 'al céntimo. Muchas gracias, quedo atento a sus preguntas.',
    actions: [
      { id: 'preguntas', do: 'Cierra con la frase y abre preguntas.' },
      { id: 'codigo', do: 'Si piden código: GitHub → credi-backend.' },
    ],
    show: [],
    ifAsked: [
      {
        q: '¿Dónde está el código del cálculo?',
        a: 'En el repositorio credi-backend de github.com/G4-Finanzas-e-Ingenieria-Economica-7651. '
          + 'Las clases son FinancialEngine, CutoffOverdueCalculator y PaymentAllocationService.',
      },
      {
        q: '¿Cómo garantizan la precisión?',
        a: 'BigDecimal, año comercial 360/30 y redondeo HALF_UP en todo el motor; la TCEA es la TIR de los flujos fechados.',
      },
      {
        q: '¿Cómo lo probaron?',
        a: 'Pruebas unitarias en backend y frontend, y pruebas E2E con Selenium sobre la aplicación completa.',
      },
    ],
    covers: ['Prueba 10'],
    minutes: 1,
  },
];
